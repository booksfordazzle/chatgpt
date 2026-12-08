const form = document.querySelector('#casting-form');
const fields = document.querySelector('#casting-fields');
const status = document.querySelector('#casting-status');
const button = form.querySelector('button');
const limits = { photos: 8 * 1024 * 1024, video: 45 * 1024 * 1024 };
const types = { photos: ['image/jpeg', 'image/png', 'image/webp'], video: ['video/mp4', 'video/quicktime', 'video/webm'] };
let receipt;
let noticeVersion;

async function request(payload) {
  const options = payload ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  } : {};
  const response = await fetch('/api/casting', options);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

form.addEventListener('change', () => { receipt = undefined; });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (button.disabled || fields.disabled) return;
  const data = new FormData(form);
  const photos = data.getAll('photos').filter(file => file.name);
  const video = data.get('video');
  const files = [...photos.map(file => ({ file, group: 'photos' })), ...(video.name ? [{ file: video, group: 'video' }] : [])];
  if (photos.length > 3 || files.some(({ file, group }) => !types[group].includes(file.type) || !file.size || file.size > limits[group])) {
    status.textContent = 'Έλεγξε τον τύπο, το μέγεθος και τον αριθμό των συνημμένων.';
    return;
  }
  const application = Object.fromEntries(['name', 'age', 'area', 'phone', 'email', 'instagram', 'experience', 'website'].map(name => [name, data.get(name)]));
  button.disabled = true;
  fields.disabled = true;
  try {
    if (!receipt) {
      status.textContent = 'Προετοιμασία αίτησης…';
      const draft = await request({
        action: 'start', application, consent: data.get('consent') === 'on', noticeVersion,
        files: files.map(({ file, group }) => ({ group, type: file.type, size: file.size }))
      });
      for (const [index, { file }] of files.entries()) {
        status.textContent = 'Μεταφόρτωση αρχείου ' + (index + 1) + ' από ' + files.length + '…';
        const response = await fetch(draft.uploads[index], {
          method: 'PUT', headers: { 'Content-Type': file.type, 'x-upsert': 'false' }, body: file
        });
        if (!response.ok) throw new Error('upload');
      }
      receipt = draft.receipt;
    }
    status.textContent = 'Αποθήκευση αίτησης…';
    await request({ action: 'finish', receipt });
    form.reset();
    receipt = undefined;
    status.textContent = 'Η αίτησή σου καταχωρίστηκε.';
  } catch (error) {
    if (['400', '409', '410'].includes(error.message)) receipt = undefined;
    status.textContent = {
      400: 'Έλεγξε τα στοιχεία σου και βεβαιώσου ότι έχεις επιλέξει τη συγκατάθεση.',
      409: 'Η αίτηση έληξε ή λείπει κάποιο συνημμένο. Δοκίμασε ξανά.',
      410: 'Η ενημέρωση απορρήτου άλλαξε. Ανανέωσε τη σελίδα για να τη διαβάσεις.',
      429: 'Έχουν γίνει πολλές προσπάθειες. Δοκίμασε ξανά σε λίγα λεπτά.',
      upload: 'Η μεταφόρτωση διακόπηκε. Δοκίμασε ξανά.'
    }[error.message] || 'Η αίτηση δεν καταχωρίστηκε. Δοκίμασε ξανά.';
  } finally {
    button.disabled = false;
    fields.disabled = false;
  }
});

request().then(({ controller, contact, retentionUntil, version }) => {
  document.querySelector('#casting-controller').textContent = controller;
  document.querySelector('#casting-retention').textContent = new Intl.DateTimeFormat('el-GR', {
    dateStyle: 'long', timeZone: 'Europe/Athens'
  }).format(new Date(Date.parse(retentionUntil) - 1));
  const link = document.querySelector('#casting-contact');
  link.textContent = contact;
  link.href = 'mailto:' + contact;
  noticeVersion = version;
  document.querySelector('#casting-notice').hidden = false;
  fields.disabled = false;
  status.textContent = '';
}).catch(() => {});
