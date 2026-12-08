import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { body, reply, sameOrigin } from '../server/creators/http.mjs';
import { store } from '../server/creators/store.mjs';
import { uuidPattern } from '../server/creators/core.mjs';
import { createSubmissionLimiter } from '../netlify/functions/lib/request-guard.mjs';

const table = '/rest/v1/casting_applications';
const bucket = 'casting-private';
const hour = 3600000;
const retentionUntil = '2027-05-31T21:00:00.000Z';
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const groups = {
  photos: { max: 3, size: 8 * 1024 ** 2, types: { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } },
  video: { max: 1, size: 45 * 1024 ** 2, types: { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' } }
};
const hash = value => createHash('sha256').update(value).digest('hex');
const timestamp = time => new Date(time).toISOString();
const limit = createSubmissionLimiter({ emailLimit: 3, ipLimit: 12 });

function configuration(env) {
  const url = new URL(env.SUPABASE_URL || env.SKIN_PROFILE_SUPABASE_URL);
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || env.SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY;
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url.origin) || url.href !== url.origin + '/' || !key) throw Error('database');
  return { url: url.origin, key };
}

function privacyNotice(env, time) {
  if (env.CASTING_ENABLED !== 'true' || (env.CRON_SECRET?.length || 0) < 16 || time >= Date.parse(retentionUntil)) {
    throw Error('inactive');
  }
  const notice = {
    controller: 'ΜΑΡΙΟΣ ΣΠΥΡΟΓΛΟΥ',
    contact: 'ermitikos@gmail.com',
    retentionUntil
  };
  return { ...notice, version: hash(JSON.stringify({ revision: 3, ...notice })) };
}

function validateApplication(input) {
  if (!input || input.website !== '') return null;
  const details = {};
  const limits = { name: 120, area: 100, phone: 30, email: 254, instagram: 80, experience: 2000 };
  for (const [field, max] of Object.entries(limits)) {
    if (typeof input[field] !== 'string' || input[field].length > max || input[field].includes('\0')) return null;
    details[field] = input[field].trim();
  }
  const age = Number(input.age);
  if (!details.name || !details.area || !/^\+?[\d ().-]{7,30}$/.test(details.phone) ||
      details.phone.replace(/\D/g, '').length < 7 || !emailPattern.test(details.email) ||
      !/^\d{2,3}$/.test(input.age) || age < 18 || age > 120) return null;
  return { ...details, age };
}

function validateFiles(files, id) {
  if (!Array.isArray(files) || files.length > 4) return null;
  const counts = { photos: 0, video: 0 };
  const manifest = [];
  for (const file of files) {
    if (!file || !Object.hasOwn(groups, file.group)) return null;
    const group = groups[file.group];
    if (++counts[file.group] > group.max || !Object.hasOwn(group.types, file.type) ||
        !Number.isInteger(file.size) || file.size < 1 || file.size > group.size) return null;
    manifest.push({ path: id + '/' + file.group + '-' + counts[file.group] + '.' + group.types[file.type], type: file.type, size: file.size });
  }
  return counts.photos >= 1 ? manifest : null;
}

function isCron(req, secret) {
  const actual = Buffer.from(req.headers?.authorization || '');
  const expected = Buffer.from('Bearer ' + secret);
  return Boolean(secret) && actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function createCastingHandler({ env = process.env, fetchImpl = fetch, now = Date.now } = {}) {
  return async (req, res) => {
    const cleanup = req.method === 'GET' && new URL(req.url, 'https://primalcore.gr').searchParams.has('cleanup');
    if (cleanup && !isCron(req, env.CRON_SECRET)) return reply(res, 401, { ok: false });
    if (!['GET', 'POST'].includes(req.method)) return reply(res, 405, { ok: false }, { Allow: 'GET, POST' });
    if (req.method === 'POST' && (!sameOrigin(req) || !/^application\/json(?:;|$)/i.test(req.headers?.['content-type'] || ''))) {
      return reply(res, 403, { ok: false });
    }

    const time = now();
    let config, notice;
    try {
      config = configuration(env);
      if (!cleanup) notice = privacyNotice(env, time);
    } catch {
      return reply(res, 503, { ok: false });
    }
    const db = store({ config, fetchImpl });
    try {
      if (cleanup) {
        const deadline = timestamp(time);
        let removed = 0;
        for (let batch = 0; batch < 10; batch++) {
          const expired = await db.request(table + '?expires_at=lte.' + deadline + '&select=id,files&order=expires_at&limit=100');
          if (!expired.length) break;
          const paths = expired.flatMap(row => row.files.map(file => file.path));
          if (paths.length) await db.request('/storage/v1/object/' + bucket, { method: 'DELETE', body: { prefixes: paths } });
          await db.request(table + '?id=in.(' + expired.map(row => row.id).join(',') + ')&expires_at=lte.' + deadline, { method: 'DELETE' });
          removed += expired.length;
          if (expired.length < 100) break;
        }
        return reply(res, 200, { ok: true, removed });
      }
      if (req.method === 'GET') return reply(res, 200, notice);
      let data;
      try { data = await body(req, 12288); } catch { return reply(res, 400, { ok: false }); }

      if (data.action === 'start') {
        if (data.noticeVersion !== notice.version) return reply(res, 410, { ok: false });
        const application = validateApplication(data.application);
        const id = randomUUID();
        const files = validateFiles(data.files, id);
        if (!application || !files || data.consent !== true) return reply(res, 400, { ok: false });
        const budget = limit(application.email, req.headers);
        if (!budget.allowed) return reply(res, 429, { ok: false }, { 'Retry-After': String(budget.retryAfter) });
        const secret = randomBytes(32).toString('base64url');
        await db.request(table, {
          method: 'POST',
          body: {
            id, receipt_hash: hash(secret), details: application, files, notice,
            consented_at: timestamp(time), expires_at: timestamp(time + 4 * hour)
          }
        });
        const uploads = await Promise.all(files.map(async file => {
          const { url } = await db.request('/storage/v1/object/upload/sign/' + bucket + '/' + file.path, { method: 'POST', body: {} });
          return config.url + '/storage/v1' + url;
        }));
        return reply(res, 200, { receipt: id + '.' + secret, uploads });
      }
      if (data.action !== 'finish' || typeof data.receipt !== 'string') return reply(res, 400, { ok: false });
      const [id, secret, extra] = data.receipt.split('.');
      if (!uuidPattern.test(id) || !/^[\w-]{43}$/.test(secret || '') || extra !== undefined) return reply(res, 400, { ok: false });
      const selector = table + '?id=eq.' + id + '&receipt_hash=eq.' + hash(secret);
      const [row] = await db.request(selector + '&select=files,consented_at,submitted_at,notice');
      if (row?.submitted_at) return reply(res, 200, { ok: true });
      if (!row || time - Date.parse(row.consented_at) >= 2 * hour) return reply(res, 409, { ok: false });

      const objects = await Promise.all(row.files.map(file => db.request('/storage/v1/object/info/' + bucket + '/' + file.path)
        .catch(error => { if (error.status === 404) return null; throw error; })));
      if (objects.some((object, index) => !object || Number(object.size) !== row.files[index].size ||
          (object.contentType || object.content_type || object.mimetype) !== row.files[index].type)) {
        return reply(res, 409, { ok: false });
      }
      const updated = await db.request(selector + '&submitted_at=is.null', {
        method: 'PATCH',
        body: { submitted_at: timestamp(time), expires_at: row.notice.retentionUntil }
      });
      const saved = updated.length || (await db.request(selector + '&submitted_at=not.is.null&select=id')).length;
      return reply(res, saved ? 200 : 409, { ok: Boolean(saved) });
    } catch {
      return reply(res, 503, { ok: false });
    }
  };
}

export default createCastingHandler();
