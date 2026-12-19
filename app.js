/* ================= Kontak PWA v1.2 — app.js ================= */
(() => {
'use strict';

/* ---------- Util ---------- */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = (s) => String(s || '').toLowerCase();
const digits = (v) => String(v || '').replace(/\D/g, '');

let _toastT;
const toast = (msg) => {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(_toastT);
  _toastT = setTimeout(() => t.classList.remove('show'), 2200);
};

/* ---------- State & Storage ---------- */
const LS_KEY = 'kontak_data_v1';
const STATE = {
  contacts: [], favorites: new Set(),
  tab: 'kontak', query: '', currentId: null,
  dark: localStorage.getItem('kontak_dark') === '1',
  installPrompt: null, prefill: null,
};

const Store = {
  load(){
    try {
      const d = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
      STATE.contacts = Array.isArray(d.contacts) ? d.contacts : [];
      STATE.favorites = new Set(d.favorites || []);
    } catch { STATE.contacts = []; STATE.favorites = new Set(); }
  },
  save(){
    localStorage.setItem(LS_KEY, JSON.stringify({
      contacts: STATE.contacts, favorites: [...STATE.favorites],
    }));
  },
  wipe(){
    localStorage.removeItem(LS_KEY);
    STATE.contacts = []; STATE.favorites = new Set();
  }
};

function seed(force = false){
  if (force){ STATE.contacts = []; STATE.favorites = new Set(); }
  if (STATE.contacts.length) return;
  const add = (c) => STATE.contacts.push({ id: uid(), ...c });
  add({ name:'Budi Santoso', phone:'+6281234567890', email:'budi@mail.com', telegram:'budisantoso', group:'Kantor' });
  add({ name:'Siti Aminah',  phone:'+6282198765432', email:'siti@mail.com', group:'Keluarga' });
  add({ name:'Ahmad Rizki',  phone:'+6285678901234', telegram:'+6285678901234', group:'Kantor' });
  add({ name:'Dewi Lestari', phone:'+6287812345678', email:'dewi@mail.com', organization:'PT Maju Bersama', group:'Keluarga' });
  STATE.favorites = new Set([STATE.contacts[0].id]);
  Store.save();
}

const groups = () => {
  const m = new Map();
  for (const c of STATE.contacts){
    const g = (c.group || '').trim();
    if (!g) continue;
    if (!m.has(g)) m.set(g, []);
    m.get(g).push(c);
  }
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
};

/* FIX: Telegram mendukung username MAUPUN nomor */
const tgLink = (v) => {
  if (!v) return '';
  const t = v.trim().replace(/^@/, '');
  if (/^\+?\d/.test(t) && digits(t).length >= 6) return 'https://t.me/+' + digits(t);
  return 'https://t.me/' + encodeURIComponent(t);
};

/* ---------- Router (FIX back button Android) ---------- */
const Router = {
  parse(){
    const h = location.hash.replace(/^#\/?/, '');
    const [head, ...rest] = h.split('/');
    const param = decodeURIComponent(rest.join('/'));
    switch (head){
      case '':        return { view:'tab', tab:'kontak' };
      case 't':       return { view:'tab', tab: param || 'kontak' };
      case 'contact': return { view:'detail', id: param };
      case 'group':   return { view:'group',  id: param };
      case 'add':     return { view:'add' };
      case 'edit':    return { view:'edit', id: param };
      case 'settings':return { view:'settings' };
      default:        return { view:'tab', tab:'kontak' };
    }
  },
  go(hash){ (location.hash === hash) ? render() : (location.hash = hash); },
  init(){
    window.addEventListener('popstate', queueRender);
    window.addEventListener('hashchange', queueRender);
    if (!location.hash) history.replaceState(null, '', '#/t/kontak');
    render();
  }
};
let _rq = false;
function queueRender(){
  if (_rq) return; _rq = true;
  requestAnimationFrame(() => { _rq = false; render(); });
}

/* ---------- Ikon aksi ---------- */
const ICON = {
  phone:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>',
  wa:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.22 1.35.19 1.86.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2z"/></svg>',
  tg:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/></svg>',
  video:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg>',
  block:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 0 1-8-8c0-1.85.63-3.55 1.69-4.9L16.9 18.31A7.96 7.96 0 0 1 12 20zm6.31-3.1L7.1 5.69A7.96 7.96 0 0 1 12 4a8 8 0 0 1 8 8c0 1.85-.63 3.55-1.69 4.9z"/></svg>',
  bell:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4a1.5 1.5 0 0 0-3 0v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>',
  clock:'<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>',
};
const actBtn = (action, label, svg, color) => `
  <button class="action-btn" data-action="${action}">
    <span class="action-icon" style="color:${color}">${svg}</span><span>${label}</span>
  </button>`;
const row = (label, value, href) => value ? `
  <div class="info-row"><div class="info-label">${label}</div>
  <div class="info-value">${href ? `<a href="${esc(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${esc(value)}</a>` : esc(value)}</div></div>` : '';

/* ---------- Render dispatcher ---------- */
function titleFor(r){
  switch (r.view){
    case 'tab': return r.tab === 'me' ? 'Me' : r.tab === 'favorit' ? 'Favorit' : r.tab === 'grup' ? 'Grup' : 'Kontak';
    case 'group': return r.id || 'Grup';
    case 'detail': { const c = STATE.contacts.find(x => x.id === r.id); return c ? (c.name || 'Detail') : 'Detail'; }
    case 'add': return 'Tambah Kontak';
    case 'edit': return 'Edit Kontak';
    case 'settings': return 'Pengaturan & Data';
  }
  return 'Kontak';
}

function render(){
  const route = Router.parse();
  const app = $('#app');
  const isTab = route.view === 'tab';

  $('#btnBack').classList.toggle('hidden', isTab);
  $('#btnEdit').classList.toggle('hidden', route.view !== 'detail');
  $('#pageTitle').textContent = titleFor(route);
  $('#tabbar').classList.toggle('hidden', !isTab);
  $('#fab').classList.toggle('hidden', !(isTab && route.tab !== 'me'));
  $$('#tabbar .tab').forEach(b => b.classList.toggle('active', isTab && b.dataset.tab === route.tab));

  STATE.tab = isTab ? route.tab : STATE.tab;
  STATE.currentId = route.id || null;

  switch (route.view){
    case 'tab':
      if (route.tab === 'favorit') renderFavorit(app);
      else if (route.tab === 'grup') renderGrup(app);
      else if (route.tab === 'me') renderMe(app);
      else renderKontak(app);
      break;
    case 'group': renderGroupDetail(app, route.id); break;
    case 'detail': renderDetail(app, route.id); break;
    case 'add': renderForm(app, null); break;
    case 'edit': renderForm(app, route.id); break;
    case 'settings': renderSettings(app); break;
  }
  app.scrollTop = 0;
}

/* ---------- Tab Kontak ----------
   FIX BUG KEYBOARD: input search TIDAK ikut di-rebuild saat mengetik.
   Hanya #listWrap yang di-render ulang (debounce 120ms). */
function renderKontak(app){
  app.innerHTML = `
    <div class="search-box">
      <input id="searchInput" type="search" placeholder="Cari kontak..."
             autocomplete="off" enterkeyhint="search" />
    </div>
    <div id="listWrap"></div>`;
  const input = $('#searchInput');
  input.value = STATE.query;
  paintKontakList();
  let t;
  input.addEventListener('input', () => {
    STATE.query = input.value;
    clearTimeout(t);
    t = setTimeout(paintKontakList, 120);
  }, { passive: true });
}
function filteredContacts(){
  const q = STATE.query.trim().toLowerCase();
  let list = STATE.contacts.slice();
  if (q) list = list.filter(c =>
    norm(c.name).includes(q) || digits(c.phone).includes(digits(q)) || norm(c.email).includes(q));
  return list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}
function paintKontakList(){
  const wrap = $('#listWrap');
  if (!wrap) return;
  wrap.innerHTML = contactListHtml(filteredContacts(), 'Belum ada kontak');
  bindList(wrap);
}
function avatarHtml(c, cls = 'avatar'){
  const initial = (c.name || '?').trim().charAt(0).toUpperCase() || '?';
  return `<div class="${cls}">${c.photo ? `<img src="${c.photo}" alt="" loading="lazy">` : esc(initial)}</div>`;
}
function contactListHtml(list, empty = 'Belum ada kontak'){
  if (!list.length) return `<div class="empty-state"><p>${empty}</p></div>`;
  return `<ul class="contact-list">` + list.map(c => `
    <li class="contact-item" data-id="${c.id}">
      ${avatarHtml(c)}
      <div class="contact-info">
        <div class="contact-name">${esc(c.name || 'Tanpa Nama')}${STATE.favorites.has(c.id) ? ' <span class="fav-star">★</span>' : ''}</div>
        <div class="contact-phone">${esc(c.phone || '—')}${c.group ? ' · ' + esc(c.group) : ''}</div>
      </div>
    </li>`).join('') + `</ul>`;
}
function bindList(scope){
  $$('.contact-item', scope).forEach(el =>
    el.addEventListener('click', () => Router.go('#/contact/' + el.dataset.id), { passive: true }));
}

/* ---------- Tab Favorit ---------- */
function renderFavorit(app){
  const list = STATE.contacts.filter(c => STATE.favorites.has(c.id))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  app.innerHTML = `<div id="listWrap">` + (list.length ? contactListHtml(list)
    : `<div class="empty-state"><p>Belum ada favorit</p><p class="muted small">Ketuk ☆ pada halaman detail kontak untuk menandai.</p></div>`) + `</div>`;
  bindList(app);
}

/* ---------- Tab Grup ---------- */
function renderGrup(app){
  const gs = groups();
  app.innerHTML = gs.length
    ? `<ul class="contact-list">` + gs.map(([name, members]) => `
        <li class="contact-item" data-group="${esc(name)}">
          <div class="avatar group-avatar">${esc(name.charAt(0).toUpperCase())}</div>
          <div class="contact-info">
            <div class="contact-name">${esc(name)}</div>
            <div class="contact-phone">${members.length} kontak</div>
          </div>
        </li>`).join('') + `</ul>`
    : `<div class="empty-state"><p>Belum ada grup</p><p class="muted small">Grup terbentuk otomatis dari field "Grup" pada kontak.</p></div>`;
  $$('[data-group]', app).forEach(el =>
    el.addEventListener('click', () => Router.go('#/group/' + encodeURIComponent(el.dataset.group)), { passive: true }));
}
function renderGroupDetail(app, name){
  const members = STATE.contacts.filter(c => (c.group || '').trim() === name);
  app.innerHTML = `<div id="listWrap">${contactListHtml(members, 'Grup kosong')}</div>`;
  bindList(app);
}

/* ---------- Tab Me ---------- */
function renderMe(app){
  const gs = groups();
  app.innerHTML = `
    <div class="profile-head">
      <div class="detail-avatar me-avatar">ME</div>
      <div class="detail-name">Saya</div>
      <div class="muted small">Ketuk ✏ untuk melengkapi profil</div>
    </div>
    <div class="stats">
      <div class="stat"><b>${STATE.contacts.length}</b><span>Kontak</span></div>
      <div class="stat"><b>${STATE.favorites.size}</b><span>Favorit</span></div>
      <div class="stat"><b>${gs.length}</b><span>Grup</span></div>
    </div>
    <ul class="menu-list">
      <li class="menu-item" data-act="dark">🌙 Mode Gelap<span class="push muted small">${STATE.dark ? 'aktif' : 'nonaktif'}</span></li>
      <li class="menu-item" data-act="install">📲 Pasang Aplikasi</li>
      <li class="menu-item" data-act="export">📤 Ekspor Kontak<span class="push muted small">.vcf</span></li>
      <li class="menu-item" data-act="sync">☁️ Sinkron dari Akun<span class="push muted small">Google · iCloud</span></li>
      <li class="menu-item" data-act="settings">⚙️ Pengaturan & Data</li>
      <li class="menu-item" data-act="sw">🛰️ Service Worker<span class="push muted small" id="swStatus">memeriksa…</span></li>
    </ul>`;
  bindMenu(app);
  updateSwStatus();
}

/* ---------- Detail ---------- */
function renderDetail(app, id){
  const c = STATE.contacts.find(x => x.id === id);
  if (!c){ app.innerHTML = `<div class="empty-state"><p>Kontak tidak ditemukan</p></div>`; return; }
  const fav = STATE.favorites.has(id);
  const tg = c.telegram ? tgLink(c.telegram) : '';
  app.innerHTML = `
    <div class="detail-header">
      ${avatarHtml(c, 'detail-avatar')}
      <div class="detail-name">${esc(c.name || 'Tanpa Nama')}${c.blocked ? ' 🚫' : ''}</div>
      ${c.organization ? `<div class="muted small">${esc(c.organization)}</div>` : ''}
    </div>
    <div class="action-row">
      ${c.phone ? actBtn('call', 'Telepon', ICON.phone, '#0f766e') : ''}
      ${c.phone ? actBtn('wa', 'WhatsApp', ICON.wa, '#25D366') : ''}
      ${tg ? actBtn('tg', 'Telegram', ICON.tg, '#0088cc') : ''}
      ${c.phone ? actBtn('video', 'Video', ICON.video, '#ea4335') : ''}
    </div>
    <div class="action-row secondary">
      ${actBtn('block', c.blocked ? 'Buka Blokir' : 'Blokir', ICON.block, '#64748b')}
      ${actBtn('notif', 'Notif', ICON.bell, '#64748b')}
      ${actBtn('remind', 'Ingatkan', ICON.clock, '#64748b')}
    </div>
    <div class="center">
      <button class="chip-btn" data-action="fav">${fav ? '★ Favorit' : '☆ Tandai favorit'}</button>
    </div>
    <div class="info-card">
      ${row('Nomor HP', c.phone, c.phone ? 'tel:' + c.phone : '')}
      ${row('Email', c.email, c.email ? 'mailto:' + c.email : '')}
      ${row('Telegram', c.telegram, tg)}
      ${row('Organisasi', c.organization)}
      ${row('Alamat', c.address)}
      ${row('Lokasi', c.location)}
      ${row('Grup', c.group)}
    </div>
    <div class="pad"><button class="btn btn-danger" data-action="delete">Hapus Kontak</button></div>`;

  $$('[data-action]', app).forEach(btn => btn.addEventListener('click', () => {
    const a = btn.dataset.action;
    if (a === 'call') location.href = 'tel:' + c.phone;
    else if (a === 'wa') window.open('https://wa.me/' + digits(c.phone), '_blank');
    else if (a === 'tg') window.open(tg, '_blank');
    else if (a === 'video') toast('Panggilan video (demo MVP)');
    else if (a === 'block'){ c.blocked = !c.blocked; Store.save(); toast(c.blocked ? 'Kontak diblokir' : 'Blokir dibuka'); render(); }
    else if (a === 'notif') toast('Notif untuk kontak ini (demo)');
    else if (a === 'remind') toast('Pengingat (demo)');
    else if (a === 'fav') toggleFav(id);
    else if (a === 'delete'){
      if (confirm('Hapus kontak ini?')){
        STATE.contacts = STATE.contacts.filter(x => x.id !== id);
        STATE.favorites.delete(id);
        Store.save(); toast('Kontak dihapus'); history.back();
      }
    }
  }, { passive: true }));
}
function toggleFav(id){
  STATE.favorites.has(id) ? STATE.favorites.delete(id) : STATE.favorites.add(id);
  Store.save();
  toast(STATE.favorites.has(id) ? 'Ditandai favorit' : 'Dihapus dari favorit');
  render();
}

/* ---------- Form Add/Edit ---------- */
const field = (label, name, type, value, req = false, rows = 0) => `
  <div class="form-group"><label>${label}${req ? ' *' : ''}</label>
  ${rows ? `<textarea name="${name}" rows="${rows}">${esc(value || '')}</textarea>`
         : `<input name="${name}" type="${type}" ${req ? 'required' : ''} value="${esc(value || '')}">`}
  </div>`;

function renderForm(app, id){
  const c = id ? (STATE.contacts.find(x => x.id === id) || {}) : (STATE.prefill || {});
  STATE.prefill = null;
  const gs = groups().map(g => g[0]);
  app.innerHTML = `
    <form id="cForm" class="pad">
      ${field('Nama', 'name', 'text', c.name, true)}
      ${field('Nomor HP', 'phone', 'tel', c.phone)}
      ${field('Email', 'email', 'email', c.email)}
      ${field('Telegram (username / nomor)', 'telegram', 'text', c.telegram)}
      ${field('Organisasi', 'organization', 'text', c.organization)}
      ${field('Alamat', 'address', 'text', c.address)}
      ${field('Lokasi', 'location', 'text', c.location)}
      <div class="form-group"><label>Grup</label>
        <input name="group" type="text" list="gl" value="${esc(c.group || '')}">
        <datalist id="gl">${gs.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
      </div>
      <div class="form-group"><label>Foto</label>
        ${c.photo ? `<img class="thumb" src="${c.photo}" alt="">` : ''}
        <input name="photo" type="file" accept="image/*">
      </div>
      <button class="btn btn-primary" type="submit">Simpan</button>
      <button class="btn btn-secondary" type="button" id="btnCancel">Batal</button>
    </form>`;

  $('#btnCancel').addEventListener('click', () => history.back(), { passive: true });
  $('#cForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    for (const [k, v] of fd.entries()) if (k !== 'photo' && String(v).trim()) data[k] = String(v).trim();
    const file = fd.get('photo');
    const finish = (photo) => {
      if (photo) data.photo = photo;
      if (id){
        const i = STATE.contacts.findIndex(x => x.id === id);
        if (i > -1) STATE.contacts[i] = { ...STATE.contacts[i], ...data };
        toast('Perubahan disimpan');
      } else {
        STATE.contacts.push({ id: uid(), ...data });
        toast('Kontak ditambahkan');
      }
      Store.save();
      history.back();
    };
    if (file && file.size) shrinkImage(file).then(finish);
    else finish(null);
  });
}
/* Kompres foto agar localStorage hemat & render cepat */
function shrinkImage(file, max = 256){
  return new Promise((res) => {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * scale);
        cv.height = Math.round(img.height * scale);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        res(cv.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => res(null);
      img.src = rd.result;
    };
    rd.onerror = () => res(null);
    rd.readAsDataURL(file);
  });
}

/* ---------- Settings ---------- */
function renderSettings(app){
  app.innerHTML = `
    <ul class="menu-list">
      <li class="menu-item" data-act="dark">🌙 Mode Gelap<span class="push muted small">${STATE.dark ? 'aktif' : ''}</span></li>
      <li class="menu-item" data-act="install">📲 Pasang Aplikasi</li>
      <li class="menu-item" data-act="export">📤 Ekspor semua (.vcf)</li>
      <li class="menu-item" data-act="import">📥 Impor dari file (.vcf)</li>
      <li class="menu-item" data-act="seed">♻️ Muat ulang data contoh</li>
      <li class="menu-item danger" data-act="reset">🗑️ Hapus semua data</li>
      <li class="menu-item" data-act="about">ℹ️ Tentang aplikasi</li>
      <li class="menu-item" data-act="sw">🛰️ Service Worker<span class="push muted small" id="swStatus">—</span></li>
      <li class="menu-item">ℹ️ Versi<span class="push muted small">1.2.0</span></li>
    </ul>`;
  bindMenu(app);
  updateSwStatus();
}
function bindMenu(scope){
  $$('[data-act]', scope).forEach(el =>
    el.addEventListener('click', () => act(el.dataset.act), { passive: true }));
}
function act(a){
  switch (a){
    case 'dark':
      STATE.dark = !STATE.dark;
      localStorage.setItem('kontak_dark', STATE.dark ? '1' : '0');
      document.body.classList.toggle('dark', STATE.dark);
      render(); break;
    case 'install': doInstall(); break;
    case 'export': VCard.exportAll(); break;
    case 'import': $('#importFile').click(); break;
    case 'seed': seed(true); toast('Data contoh dimuat ulang'); Router.go('#/t/kontak'); break;
    case 'reset': confirmReset(); break;
    case 'about': Sheet.open('Tentang Kontak', `
      <p class="small">Prototype PWA aplikasi kontak. Semua data disimpan di localStorage perangkatmu — tidak dikirim ke server mana pun.</p>
      <p class="small muted" style="margin-top:8px">Fitur Scan Kartu Nama dan Sinkron Akun adalah simulasi untuk keperluan MVP.</p>
      <p class="small muted" style="margin-top:12px">Versi 1.2.0 · 19 Des 2026</p>`); break;
    case 'sw': toast('Service Worker: ' + swText()); break;
    case 'settings': Router.go('#/settings'); break;
    case 'sync': openSync(); break;
  }
}
function confirmReset(){
  Sheet.open('Hapus Semua Data', `
    <p class="small">Tindakan ini menghapus <b>semua kontak & favorit</b> dari perangkat. Tidak dapat dibatalkan.</p>
    <div class="row-btns">
      <button class="btn btn-secondary" data-close>Batal</button>
      <button class="btn btn-danger" id="wipeYes">Ya, Hapus</button>
    </div>`);
  $('#wipeYes').addEventListener('click', () => {
    Store.wipe(); Store.save();
    Sheet.close(); toast('Semua data dihapus');
    Router.go('#/t/kontak');
  });
}

/* ---------- Sheet helper ---------- */
const Sheet = {
  open(title, html){
    $('#sheetTitle').textContent = title;
    $('#sheetBody').innerHTML = html;
    $('#sheet').classList.remove('hidden');
  },
  close(){ $('#sheet').classList.add('hidden'); }
};

/* ---------- Add sheet (4 opsi) ---------- */
function openAdd(){
  Sheet.open('Tambah Kontak', `
    <p class="muted small">Pilih cara menambahkan kontak baru</p>
    <div class="opt-grid">
      <button class="opt" data-opt="manual"><span class="opt-ico">⌨️</span><b>Isi Manual</b><small>Ketik nama, nomor, email sendiri</small></button>
      <button class="opt" data-opt="import"><span class="opt-ico">📂</span><b>Impor dari File</b><small>.vcf / vCard dari perangkat lain</small></button>
      <button class="opt" data-opt="scan"><span class="opt-ico">📇</span><b>Scan Kartu Nama</b><small>OCR otomatis isi field</small></button>
      <button class="opt" data-opt="sync"><span class="opt-ico">☁️</span><b>Sinkron dari Akun</b><small>Google, iCloud, Exchange</small></button>
    </div>`);
  $$('#sheetBody [data-opt]').forEach(b => b.addEventListener('click', () => {
    const o = b.dataset.opt;
    Sheet.close();
    if (o === 'manual') Router.go('#/add');
    else if (o === 'import') $('#importFile').click();
    else if (o === 'scan') openScan();
    else openSync();
  }, { passive: true }));
}

/* ---------- Scan kartu nama (simulasi OCR) ---------- */
function openScan(){
  Sheet.open('Scan Kartu Nama', `
    <p class="muted small">Foto atau pilih gambar kartu nama — OCR akan mengisi field otomatis (simulasi).</p>
    <div class="scan-preview" id="scanPreview">📇<span>Belum ada gambar</span></div>
    <div class="scan-status muted" id="scanStatus"></div>
    <button class="btn btn-primary" id="scanPick">Ambil / Pilih Foto Kartu</button>`);
  $('#scanPick').addEventListener('click', () => $('#scanFile').click(), { passive: true });
}

/* ---------- Sinkron akun (simulasi) ---------- */
function openSync(){
  Sheet.open('Sinkron dari Akun', `
    <p class="muted small">Simulasi penarikan kontak dari akun cloud (Google / iCloud / Exchange).</p>
    <div class="scan-status muted" id="syncStatus"></div>
    <button class="btn btn-primary" id="syncGo">Tarik Kontak (simulasi)</button>`);
  $('#syncGo').addEventListener('click', () => {
    $('#syncStatus').textContent = 'Menghubungi server…';
    setTimeout(() => {
      const extra = [
        { name:'Rina Cloud', phone:'+628991122334', email:'rina@cloud.id' },
        { name:'Andi Cloud', phone:'+628995566777', group:'Kantor' },
      ];
      let n = 0;
      for (const c of extra)
        if (!STATE.contacts.some(x => x.phone === c.phone)){ STATE.contacts.push({ id: uid(), ...c }); n++; }
      Store.save();
      $('#syncStatus').textContent = 'Selesai: ' + n + ' kontak baru';
      render();
      toast(n ? n + ' kontak disinkronkan' : 'Tidak ada kontak baru');
      setTimeout(Sheet.close, 600);
    }, 1400);
  }, { passive: true });
}

/* ---------- vCard (FIX: foto base64 tampil) ---------- */
const VCard = {
  parse(text){
    text = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, ''); // unfolding
    const out = [];
    for (const block of text.split(/END:VCARD/i)){
      if (!/BEGIN:VCARD/i.test(block)) continue;
      const c = { id: uid() };
      for (const line of block.split(/\r?\n/)){
        if (!line || /^BEGIN:VCARD/i.test(line)) continue;
        const idx = line.indexOf(':');
        if (idx < 0) continue;
        const key = line.slice(0, idx).toUpperCase();
        const val = line.slice(idx + 1);
        if (key.includes('FN')) c.name = this.decode(val);
        else if (key === 'N' && !c.name){
          const p = val.split(';');
          c.name = this.decode([p[1], p[0]].filter(Boolean).join(' '));
        }
        else if (key.includes('TEL') && !c.phone) c.phone = val.replace(/[^+\d]/g, '');
        else if (key.includes('EMAIL') && !c.email) c.email = this.decode(val);
        else if (key.includes('ORG') && !c.organization) c.organization = this.decode(val.split(';')[0]);
        else if (key.includes('ADR') && !c.address) c.address = this.decode(val.split(';').filter(s => s.trim()).join(', '));
        else if (key.includes('PHOTO') && !c.photo) c.photo = this.parsePhoto(key, val);
      }
      if (c.name || c.phone) out.push(c);
    }
    return out;
  },
  parsePhoto(key, val){
    const k = key.toUpperCase();
    if (k.includes('ENCODING=B') || k.includes('ENCODING=BASE64')){
      const type = k.includes('TYPE=PNG') ? 'png' : 'jpeg';
      return `data:image/${type};base64,` + val.replace(/\s/g, '');
    }
    if (val.startsWith('data:')) return val;
    if (k.includes('VALUE=URI')) return val;
    if (/^[A-Za-z0-9+/=]+$/.test(val.replace(/\s/g, '')) && val.length > 100)
      return 'data:image/jpeg;base64,' + val.replace(/\s/g, '');
    return null;
  },
  decode(s){
    return String(s || '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  },
  exportAll(){
    if (!STATE.contacts.length){ toast('Tidak ada kontak'); return; }
    const vc = STATE.contacts.map(c => {
      let v = 'BEGIN:VCARD\nVERSION:3.0\n' + `FN:${c.name || ''}\n`;
      if (c.phone) v += `TEL;TYPE=CELL:${c.phone}\n`;
      if (c.email) v += `EMAIL:${c.email}\n`;
      if (c.organization) v += `ORG:${c.organization}\n`;
      if (c.address) v += `ADR;TYPE=HOME:;;${c.address}\n`;
      if (c.telegram) v += `NOTE:Telegram: ${c.telegram}\n`;
      if (c.photo && c.photo.startsWith('data:image/')){
        const [meta, b64] = c.photo.split(',');
        v += `PHOTO;ENCODING=b;TYPE=${meta.includes('png') ? 'PNG' : 'JPEG'}:${b64}\n`;
      }
      return v + 'END:VCARD\n';
    }).join('');
    const url = URL.createObjectURL(new Blob([vc], { type: 'text/vcard' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'kontak.vcf' });
    a.click(); URL.revokeObjectURL(url);
    toast(STATE.contacts.length + ' kontak diekspor');
  },
  import(file){
    const rd = new FileReader();
    rd.onload = () => {
      const list = this.parse(rd.result);
      if (!list.length){ toast('Tidak ada kontak valid di file'); return; }
      STATE.contacts.push(...list);
      Store.save(); render();
      toast(list.length + ' kontak diimpor');
    };
    rd.readAsText(file);
  }
};

/* ---------- SW & Install ---------- */
function swText(){
  if (!('serviceWorker' in navigator)) return 'tidak didukung';
  return navigator.serviceWorker.controller ? 'aktif ✓' : 'menunggu…';
}
function updateSwStatus(){
  const el = $('#swStatus');
  if (el) el.textContent = swText();
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.ready.then(() => {
      const e2 = $('#swStatus');
      if (e2) e2.textContent = 'aktif ✓';
    }).catch(() => {});
}
function doInstall(){
  if (STATE.installPrompt){ STATE.installPrompt.prompt(); STATE.installPrompt = null; }
  else toast('Menu browser → "Tambahkan ke Layar Utama"');
}

/* ---------- Init ---------- */
function init(){
  document.body.classList.toggle('dark', STATE.dark);
  Store.load();
  if (localStorage.getItem('kontak_seeded') === null){
    seed(); localStorage.setItem('kontak_seeded', '1');
  }

  $('#btnBack').addEventListener('click', () => history.back(), { passive: true });
  $('#btnEdit').addEventListener('click', () => {
    const r = Router.parse();
    if (r.view === 'detail') Router.go('#/edit/' + r.id);
  }, { passive: true });
  $('#btnMore').addEventListener('click', () => Router.go('#/settings'), { passive: true });
  $('#fab').addEventListener('click', openAdd, { passive: true });
  $$('#tabbar .tab').forEach(b =>
    b.addEventListener('click', () => Router.go('#/t/' + b.dataset.tab), { passive: true }));
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.id === 'sheet' || e.target.closest('[data-close]')) Sheet.close();
  });
  $('#importFile').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) VCard.import(f);
  });
  $('#scanFile').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const pv = $('#scanPreview'), st = $('#scanStatus');
      if (pv) pv.innerHTML = `<img src="${rd.result}" alt="">`;
      if (st) st.textContent = 'Mendeteksi kartu…';
      setTimeout(() => {
        STATE.prefill = {
          name:'Ir. Rina Kartika, M.T.', phone:'+6281122334455',
          email:'rina.k@contoh.co.id', organization:'PT Kartika Teknik',
          address:'Jl. Melati No. 12, Bandung', group:'Kantor',
        };
        Sheet.close();
        toast('OCR selesai (simulasi) — periksa field');
        Router.go('#/add');
      }, 1500);
    };
    rd.readAsDataURL(f);
  });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); STATE.installPrompt = e;
  });

  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('./sw.js').catch(() => {});

  Router.init();
}
init();
})();