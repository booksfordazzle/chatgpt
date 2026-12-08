const statusLine = document.querySelector('#casting-status');
const login = document.querySelector('#casting-login');
const records = document.querySelector('#casting-records');
const pages = document.querySelector('#casting-pages');
const previous = document.querySelector('#casting-prev');
const next = document.querySelector('#casting-next');
const time = new Intl.DateTimeFormat('el-GR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Athens' });
const fields = { age: 'Ηλικία', area: 'Περιοχή', phone: 'Τηλέφωνο', email: 'Email', instagram: 'Instagram', experience: 'Προηγούμενη εμπειρία' };
let page = 0;

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function attachmentUrl(id, file, inline = false) {
  const params = new URLSearchParams({ id, file });
  if (inline) params.set('inline', '1');
  return '/api/casting-admin?' + params;
}

function photoCarousel(id, photos) {
  const gallery = element('section', '');
  gallery.className = 'casting-carousel';
  gallery.setAttribute('aria-label', 'Φωτογραφίες αίτησης');
  const stage = element('div', '');
  stage.className = 'casting-carousel-stage';
  const fallback = element('a', 'Άνοιγμα φωτογραφίας σε νέα καρτέλα');
  fallback.target = '_blank';
  fallback.rel = 'noopener noreferrer';
  fallback.hidden = true;
  stage.append(fallback);
  gallery.append(stage);

  const controls = element('div', '');
  controls.className = 'casting-carousel-controls';
  const back = element('button', '‹');
  const forward = element('button', '›');
  back.type = forward.type = 'button';
  back.setAttribute('aria-label', 'Προηγούμενη φωτογραφία');
  forward.setAttribute('aria-label', 'Επόμενη φωτογραφία');
  const count = element('span', '');
  count.setAttribute('aria-live', 'polite');
  controls.append(back, count, forward);
  if (photos.length > 1) gallery.append(controls);

  let index = 0;
  let activeImage;
  function show(position) {
    index = (position + photos.length) % photos.length;
    const photo = photos[index];
    const image = element('img', '');
    activeImage?.remove();
    activeImage = image;
    fallback.hidden = true;
    fallback.href = attachmentUrl(id, photo);
    image.alt = 'Φωτογραφία ' + (index + 1) + ' από ' + photos.length;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      if (activeImage !== image) return;
      image.hidden = true;
      fallback.hidden = false;
    });
    image.src = attachmentUrl(id, photo, true);
    stage.prepend(image);
    count.textContent = (index + 1) + ' / ' + photos.length;
  }

  back.addEventListener('click', () => show(index - 1));
  forward.addEventListener('click', () => show(index + 1));
  gallery.addEventListener('keydown', event => {
    if (photos.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    show(index + (event.key === 'ArrowLeft' ? -1 : 1));
  });
  show(0);
  return gallery;
}

function render(application) {
  const card = element('article', '');
  const date = element('time', time.format(new Date(application.submittedAt)));
  date.dateTime = application.submittedAt;
  card.append(element('h2', application.details.name || 'Αίτηση casting'), date);
  const items = element('dl', '');
  for (const [field, label] of Object.entries(fields)) {
    const value = String(application.details[field] ?? '');
    const item = element('div', '');
    const description = element('dd', value || '—');
    const href = field === 'email' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value) ? 'mailto:' + encodeURIComponent(value)
      : field === 'phone' && /^\+?[\d ().-]{7,30}$/.test(value) ? 'tel:' + value.replace(/[^\d+]/g, '') : '';
    if (href) {
      const link = element('a', value);
      link.href = href;
      description.replaceChildren(link);
    }
    item.append(element('dt', label), description);
    items.append(item);
  }
  card.append(items);
  const photos = application.files.filter(file => file.startsWith('photos-'));
  if (photos.length) card.append(photoCarousel(application.id, photos));
  const video = application.files.find(file => file.startsWith('video-'));
  if (video) {
    const links = element('div', '');
    links.className = 'casting-attachments';
    const link = element('a', 'Βίντεο');
    link.href = attachmentUrl(application.id, video);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    links.append(link);
    card.append(links);
  }
  return card;
}

async function load(target) {
  previous.disabled = next.disabled = true;
  login.hidden = true;
  records.replaceChildren();
  statusLine.textContent = 'Φόρτωση αιτήσεων…';
  try {
    const response = await fetch('/api/casting-admin?page=' + target, { cache: 'no-store' });
    if (response.status === 401) {
      pages.hidden = true;
      statusLine.textContent = 'Συνδέσου ως διαχειριστής και άνοιξε ξανά αυτή τη σελίδα.';
      login.hidden = false;
      return;
    }
    if (response.status === 403) {
      pages.hidden = true;
      statusLine.textContent = 'Η πρόσβαση επιτρέπεται μόνο στον ιδιοκτήτη του λογαριασμού.';
      return;
    }
    if (!response.ok) throw Error('load');
    const result = await response.json();
    records.replaceChildren(...result.applications.map(render));
    page = target;
    statusLine.textContent = result.applications.length ? 'Σελίδα ' + (page + 1) : 'Δεν υπάρχουν αιτήσεις σε αυτή τη σελίδα.';
    previous.disabled = page === 0;
    next.disabled = !result.hasNext;
    pages.hidden = page === 0 && !result.hasNext;
  } catch {
    pages.hidden = true;
    statusLine.textContent = 'Οι αιτήσεις δεν φορτώθηκαν. Ανανέωσε τη σελίδα για να δοκιμάσεις ξανά.';
  }
}

previous.addEventListener('click', () => load(page - 1));
next.addEventListener('click', () => load(page + 1));
window.addEventListener('pageshow', event => { if (event.persisted) load(page); });
load(0);
