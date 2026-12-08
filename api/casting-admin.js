import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { store } from '../server/creators/store.mjs';
import { resolveAdminSession } from '../server/creators/admin-session.mjs';
import { uuidPattern } from '../server/creators/core.mjs';
import { reply } from '../server/creators/http.mjs';

const pageSize = 30;
const fileNamePattern = /^(?:photos-[1-3]\.(?:jpg|png|webp)|video-1\.(?:mp4|mov|webm))$/;
const photoTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const readFields = ['name', 'age', 'area', 'phone', 'email', 'instagram', 'experience'];

function attachments(row) {
  return row.files.filter(file => {
    const [folder, name, extra] = String(file?.path || '').split('/');
    return folder === row.id && extra === undefined && fileNamePattern.test(name);
  });
}

function application(row) {
  return {
    id: row.id,
    submittedAt: row.submitted_at,
    details: Object.fromEntries(readFields.map(field => [field, row.details?.[field] ?? ''])),
    files: attachments(row).map(file => file.path.split('/')[1])
  };
}

export function createCastingAdminHandler(options = {}) {
  return async (req, res) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (req.method !== 'GET') return reply(res, 405, { ok: false }, { Allow: 'GET' });
    // The shared session is owner-only here. Creator managers and viewers cannot see applicants.
    try {
      const db = store(options);
      const session = await resolveAdminSession(req, db);
      if (!session || !uuidPattern.test(session.user?.id)) return reply(res, 401, { ok: false });
      if (session.cookies) res.setHeader('Set-Cookie', session.cookies);
      if (await db.rpc('creator_admin_role', { p_user: session.user.id }) !== 'owner') return reply(res, 403, { ok: false });

      const query = new URL(req.url, 'https://primalcore.gr').searchParams;
      const base = '/rest/v1/casting_applications?submitted_at=not.is.null&expires_at=gt.' + encodeURIComponent(new Date().toISOString());
      if (query.has('file')) {
        const id = query.get('id');
        const name = query.get('file');
        if (!uuidPattern.test(id) || !fileNamePattern.test(name)) return reply(res, 400, { ok: false });
        const imageType = query.has('inline') && name.startsWith('photos-') ? photoTypes[name.split('.')[1]] : null;
        if (query.has('inline') && !imageType) return reply(res, 400, { ok: false });
        const [row] = await db.request(base + '&id=eq.' + id + '&select=id,files&limit=1');
        const path = id + '/' + name;
        if (!row || !attachments(row).some(file => file.path === path)) return reply(res, 404, { ok: false });
        const { signedURL } = await db.request('/storage/v1/object/sign/casting-private/' + path, {
          method: 'POST', body: { expiresIn: 120 }
        });
        const target = new URL('/storage/v1' + signedURL, db.config.url);
        if (target.origin !== db.config.url || target.pathname !== '/storage/v1/object/sign/casting-private/' + path ||
            !target.searchParams.get('token')) throw Error('signed_attachment_url');
        if (imageType) {
          const image = await (options.fetchImpl || fetch)(target.href, { redirect: 'error', signal: AbortSignal.timeout(15000) });
          if (!image.ok) return reply(res, image.status === 404 ? 404 : 503, { ok: false });
          if (image.headers.get('content-type')?.split(';')[0] !== imageType || !image.body) {
            return reply(res, 415, { ok: false });
          }
          res.statusCode = 200;
          res.setHeader('Cache-Control', 'private, no-store');
          res.setHeader('Content-Type', imageType);
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
          await pipeline(Readable.fromWeb(image.body), res);
          return;
        }
        res.statusCode = 302;
        res.setHeader('Location', target.href);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        return res.end();
      }

      const page = query.get('page') ?? '0';
      if (!/^\d{1,5}$/.test(page)) return reply(res, 400, { ok: false });
      const rows = await db.request(base + '&select=id,details,files,submitted_at&order=submitted_at.desc,id.desc&limit=' +
        (pageSize + 1) + '&offset=' + Number(page) * pageSize);
      return reply(res, 200, { applications: rows.slice(0, pageSize).map(application), hasNext: rows.length > pageSize });
    } catch (error) {
      if (res.headersSent || res.destroyed) return;
      return reply(res, error.status === 404 ? 404 : 503, { ok: false });
    }
  };
}

export default createCastingAdminHandler();
