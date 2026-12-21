/* Kontak PWA v1.3 — routing, storage, vCard, OCR demo */
(() => {
'use strict';

/* ---------- State ---------- */
const S = {
  contacts: [], favorites: new Set(), groups: [],
  profile: { name: 'Saya', phone: '', email: '', photo: '' },
  view: 'kontak', params: {}, query: '', sortAsc: true,
  dark: localStorage.getItem('darkMode') === 'true',
  deferred: null, formDraft: null, swStatus: ('serviceWorker' in navigator) ? 'memeriksa…' : 'tidak didukung',
};
const $  = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
let toastT;
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2200); };
const initial = (n) => (n || '?').trim().charAt(0).toUpperCase();

/* ---------- Storage ---------- */
const DB = {
  load() {
    try {
      const d = JSON.parse(localStorage.getItem('kontak_data') || '{}');
      S.contacts = d.contacts || [];
      S.favorites = new Set(d.favorites || []);
      S.groups = d.groups || [];
      S.profile = Object.assign({ name: 'Saya', phone: '', email: '', photo: '' }, d.profile || {});
    } catch (e) { /* data rusak → mulai kosong */ }
  },
  save() {
    localStorage.setItem('kontak_data', JSON.stringify({
      contacts: S.contacts, favorites: [...S.favorites], groups: S.groups, profile: S.profile,
    }));
  },
  wipe() { S.contacts = []; S.favorites = new Set(); S.groups = []; S.profile = { name: 'Saya', phone: '', email: '', photo: '' }; },
};

const SAMPLE = [
  { name: 'Budi Santoso',  phone: '+6281234567890', email: 'budi@mail.com',  telegram: 'budisantoso', favorite: true },
  { name: 'Siti Aminah',   phone: '+6282198765432', email: 'siti@mail.com',  group: 'Keluarga' },
  { name: 'Ahmad Rizki',   phone: '+6285678901234', telegram: '+6285678901234', group: 'Kantor' },
  { name: 'Dewi Lestari',  phone: '+6287812345678', email: 'dewi@mail.com',  organization: 'PT Maju', group: 'Kantor' },
];
function seed() {
  S.contacts = SAMPLE.map(c => { const { favorite, ...rest } = c; return { id: uid(), ...rest }; });
  S.favorites = new Set(S.contacts.filter((c, i) => SAMPLE[i].favorite).map(c => c.id));
  S.groups = ['Keluarga', 'Kantor'];
  DB.save();
}

/* ---------- Router (back button Android aman) ---------- */
const TABS = ['kontak', 'favorit', 'grup', 'me'];
function hashFor(view, p = {}) {
  switch (view) {
    case 'kontak': return '';
    case 'favorit': return 'favorit';
    case 'grup': return 'grup';
    case 'grup-detail': return 'grup/' + encodeURIComponent(p.id || '');
    case 'me': return 'me';
    case 'detail': return 'kontak/' + (p.id || '');
    case 'add': return 'add';
    case 'edit': return 'edit/' + (p.id || '');
    case 'scan': return 'scan';
    case 'settings': return 'settings';
    default: return '';
  }
}
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  if (!h) return { view: 'kontak', params: {} };
  const [a, b] = h.split('/');
  if (a === 'favorit') return { view: 'favorit', params: {} };
  if (a === 'grup')    return b ? { view: 'grup-detail', params: { id: decodeURIComponent(b) } } : { view: 'grup', params: {} };
  if (a === 'me')      return { view: 'me', params: {} };
  if (a === 'kontak')  return { view: 'detail', params: { id: b } };
  if (a === 'add')     return { view: 'add', params: {} };
  if (a === 'edit')    return { view: 'edit', params: { id: b } };
  if (a === 'scan')    return { view: 'scan', params: {} };
  if (a === 'settings')return { view: 'settings', params: {} };
  return { view: 'kontak', params: {} };
}
const Router = {
  go(view, params = {}) {
    const h = hashFor(view, params);
    history.pushState({ view, params }, '', '#' + (h ? '/' + h : ''));
    this.render(view, params);
  },
  render(view, params = {}) {
    S.view = view; S.params = params;
    const isTab = TABS.includes(view);
    document.body.classList.toggle('nav-visible', isTab);
    $('#bottomNav').classList.toggle('hidden', !isTab);
    $$('#bottomNav .nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === (view === 'grup-detail' ? 'grup' : view)));
    $('#btnBack').classList.toggle('hidden', view === 'kontak');
    $('#btnEdit').classList.toggle('hidden', view !== 'detail');
    $('#btnMore').classList.toggle('hidden', !(isTab || view === 'detail'));
    $('#fab').classList.toggle('hidden', !['kontak', 'favorit', 'grup', 'grup-detail'].includes(view));
    $('#pageTitle').textContent = ({
      kontak: 'Kontak', favorit: 'Favorit', grup: 'Grup', 'grup-detail': params.id || 'Grup',
      me: 'Me', detail: 'Detail Kontak', add: 'Tambah Kontak', edit: 'Edit Kontak',
      scan: 'Scan Kartu Nama', settings: 'Pengaturan',
    })[view] || 'Kontak';
    $('#app').innerHTML = Views[view] ? Views[view](params) : Views.kontak();
    if (BIND[view]) BIND[view](params);
    $$('[data-sw-status]').forEach(el => el.textContent = S.swStatus);
  },
};
window.addEventListener('popstate', (e) => {
  if (Modal.open && !(e.state && e.state.modal)) { Modal._domHide(); return; }
  const st = (e.state && e.state.view) ? e.state : parseHash();
  Router.render(st.view, st.params || {});
});

/* ---------- Modal (masuk history agar back menutup modal) ---------- */
const Modal = {
  open: false, pushed: false,
  show(title, html) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = html;
    $('#modal').classList.remove('hidden');
    this.open = true;
    if (!this.pushed) { history.pushState({ view: S.view, params: S.params, modal: true }, ''); this.pushed = true; }
  },
  hide() { if (this.pushed) history.back(); else this._domHide(); },
  forceHide() { this._domHide(); },
  _domHide() { this.open = false; this.pushed = false; $('#modal').classList.add('hidden'); $('#modalBody').innerHTML = ''; },
};

/* ---------- List & pencarian ---------- */
function filtered(list) {
  const q = S.query.trim().toLowerCase();
  const arr = list.filter(c => !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q) || (c.email || '').toLowerCase().includes(q) || (c.organization || '').toLowerCase().includes(q));
  arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'id', { numeric: true }) * (S.sortAsc ? 1 : -1));
  return arr;
}
/* BARU: subtitle = nomor · organisasi · grup → kontak bernama sama mudah dibedakan */
function subtitle(c) {
  return [c.phone, c.organization, c.group].filter(Boolean).join(' · ') || '—';
}
function itemHtml(c) {
  const av = c.photo ? `<img src="${c.photo}" alt="">` : esc(initial(c.name));
  return `<div class="contact-item" data-open="${c.id}">
    <div class="avatar">${av}</div>
    <div class="contact-info">
      <div class="contact-name">${esc(c.name || 'Tanpa Nama')}${S.favorites.has(c.id) ? ' <span class="fav-star">★</span>' : ''}</div>
      <div class="contact-phone">${esc(subtitle(c))}</div>
    </div></div>`;
}
function groupedListHtml(arr) {
  if (!arr.length) return `<div class="empty-state"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg><p>${S.query ? 'Tidak ada hasil untuk "' + esc(S.query) + '"' : 'Belum ada kontak'}</p></div>`;
  let html = '', cur = '';
  for (const c of arr) {
    const L = initial(c.name);
    if (L !== cur) { cur = L; html += `<div class="section-header">${esc(L)}</div>`; }
    html += itemHtml(c);
  }
  return html;
}
function updateKontakList() {
  const arr = filtered(S.contacts);
  const host = $('#listHost');
  if (host) host.innerHTML = groupedListHtml(arr);
  const cl = $('#countLabel');
  if (cl) cl.textContent = arr.length + ' kontak';
  const ch = $('#sortChip');
  if (ch) ch.textContent = S.sortAsc ? 'A→Z' : 'Z→A';
}
/* FIX BUG PENCARIAN: listener di level document (delegation) — tidak hilang walau view re-render */
let searchT;
function queueSearch(v) {
  S.query = v;
  clearTimeout(searchT);
  searchT = setTimeout(updateKontakList, 120);
}
document.addEventListener('input',  (e) => { if (e.target && e.target.id === 'searchInput') queueSearch(e.target.value); });
document.addEventListener('search', (e) => { if (e.target && e.target.id === 'searchInput') queueSearch(e.target.value); }); // tombol clear (×)

/* ---------- Telegram: username opsional, fallback otomatis nomor HP (FIX) ---------- */
function telegramLink(v) {
  if (!v) return '';
  const t = v.trim().replace(/^@/, '');
  if (/^\+?\d[\d\s\-()]{6,}$/.test(t)) return 'https://t.me/+' + t.replace(/\D/g, '');
  return 'https://t.me/' + encodeURIComponent(t);
}
function telegramLinkFor(c) {
  if (!c) return '';
  if (c.telegram) return telegramLink(c.telegram);          // username / nomor manual
  if (c.phone)    return 'https://t.me/+' + c.phone.replace(/\D/g, ''); // otomatis dari nomor HP
  return '';
}

/* ---------- Views ---------- */
const Views = {
  kontak() {
    return `<div class="search-box"><input id="searchInput" type="search" placeholder="Cari kontak..." value="${esc(S.query)}" autocomplete="off" enterkeyhint="search"></div>
    <div class="list-meta"><span id="countLabel"></span><button id="sortChip" class="chip" data-action="sortToggle">${S.sortAsc ? 'A→Z' : 'Z→A'}</button></div>
    <div id="listHost"></div>`;
  },
  favorit() {
    const arr = filtered(S.contacts.filter(c => S.favorites.has(c.id)));
    return `<div class="list-meta"><span>${arr.length} favorit</span></div>` +
      (arr.length ? arr.map(itemHtml).join('') :
       `<div class="empty-state"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg><p>Belum ada favorit</p><p style="font-size:13px;margin-top:6px">Tandai kontak lewat tombol ☆ di halaman detail</p></div>`);
  },
  grup() {
    const count = {};
    S.contacts.forEach(c => { if (c.group) count[c.group] = (count[c.group] || 0) + 1; });
    const names = [...new Set([...S.groups, ...Object.keys(count)])].sort();
    return `<div class="list-meta"><span>${names.length} grup</span><button class="chip" data-action="newGroup">+ Grup baru</button></div>` +
      (names.length ? names.map(g => `
        <div class="contact-item" data-action="openGroup" data-value="${esc(g)}">
          <div class="avatar" style="background:#64748b"><svg viewBox="0 0 24 24" width="22" height="22"><path fill="#fff" d="M16 11c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 3-1.34 3-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg></div>
          <div class="contact-info"><div class="contact-name">${esc(g)}</div><div class="contact-phone">${count[g] || 0} anggota</div></div>
        </div>`).join('') :
       `<div class="empty-state"><p>Belum ada grup</p><p style="font-size:13px;margin-top:6px">Isi field "Grup" saat menambah kontak, atau buat grup baru</p></div>`);
  },
  'grup-detail'(p) {
    const arr = filtered(S.contacts.filter(c => c.group === p.id));
    return `<div class="list-meta"><span>${arr.length} anggota</span></div>` +
      (arr.length ? arr.map(itemHtml).join('') : `<div class="empty-state"><p>Grup ini belum punya anggota</p></div>`);
  },
  me() {
    const p = S.profile;
    const av = p.photo ? `<img src="${p.photo}" alt="">` : esc(initial(p.name));
    return `<div class="profile-card" data-action="editProfile">
      <div class="avatar">${av}</div>
      <div style="flex:1;min-width:0">
        <div class="p-name">${esc(p.name || 'Saya')}</div>
        <div class="p-hint">${esc(p.phone || p.email || 'Ketuk ✏ untuk melengkapi profil')}</div>
      </div>
    </div>
    <div class="stats-row">
      <div class="stat"><b>${S.contacts.length}</b><span>Kontak</span></div>
      <div class="stat"><b>${S.favorites.size}</b><span>Favorit</span></div>
      <div class="stat"><b>${new Set([...S.groups, ...S.contacts.map(c => c.group).filter(Boolean)]).size}</b><span>Grup</span></div>
    </div>
    <ul class="menu-list" style="margin-top:10px">
      <li class="menu-item" data-action="toggleDark"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8A9.06 9.06 0 0 0 12 3z"/></svg><div>Mode Gelap<span class="desc">Nyaman untuk malam hari</span></div><span class="muted">${S.dark ? '✓ aktif' : ''}</span></li>
      <li class="menu-item" data-action="install"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z"/></svg><div>Pasang Aplikasi<span class="desc">Jalankan seperti aplikasi native</span></div></li>
      <li class="menu-item" data-action="export"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg><div>Ekspor Kontak<span class="desc">Unduh semua sebagai file .vcf</span></div></li>
      <li class="menu-item" data-action="sync"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg><div>Sinkron dari Akun<span class="desc">Google · iCloud · Exchange (demo)</span></div></li>
      <li class="menu-item" data-action="openSettings"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.14 12.94a7.07 7.07 0 0 0 .06-.94 7.07 7.07 0 0 0-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.61 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.07 7.07 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.34.61.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.04.24.25.42.5.42h3.84c.25 0 .46-.18.5-.42l.36-2.54a7.03 7.03 0 0 0 1.62-.94l2.39.96c.24.1.5 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z"/></svg><div>Pengaturan & Data<span class="desc">Impor, reset, status PWA</span></div></li>
    </ul>`;
  },
  detail(p) {
    const c = S.contacts.find(x => x.id === p.id);
    if (!c) return `<div class="empty-state"><p>Kontak tidak ditemukan</p></div>`;
    const av = c.photo ? `<img src="${c.photo}" alt="">` : esc(initial(c.name));
    const tg = telegramLinkFor(c);   // BARU: selalu ada selama ada nomor HP
    const act = (a, v, color, label, path) => `
      <button class="action-btn" data-action="${a}" data-value="${esc(v)}">
        <span class="action-icon" style="color:${color}"><svg viewBox="0 0 24 24"><path fill="currentColor" d="${path}"/></svg></span>${label}</button>`;
    return `<div class="detail-header"><div class="detail-avatar">${av}</div>
      <div class="detail-name">${esc(c.name || 'Tanpa Nama')}</div>
      ${c.organization ? `<div style="color:var(--text-muted);margin-top:4px">${esc(c.organization)}</div>` : ''}</div>
    <div class="action-row">
      ${c.phone ? act('call', c.phone, '#0f766e', 'Telepon', 'M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z') : ''}
      ${c.phone ? act('wa', c.phone, '#25D366', 'WhatsApp', 'M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.22 1.35.19 1.86.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2z') : ''}
      ${tg ? act('telegram', tg, '#0088cc', 'Telegram', 'M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z') : ''}
      ${c.phone ? act('video', c.phone, '#ea4335', 'Video', 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z') : ''}
    </div>
    <div class="action-row" style="padding-top:0">
      ${act('demo', '', '#64748b', 'Blokir', 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM4 12c0-4.42 3.58-8 8-8 1.85 0 3.55.63 4.9 1.69L5.69 16.9A7.96 7.96 0 0 1 4 12zm8 8c-1.85 0-3.55-.63-4.9-1.69L18.31 7.1A7.96 7.96 0 0 1 20 12c0 4.42-3.58 8-8 8z')}
      ${act('demo', '', '#64748b', 'Notif', 'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z')}
      ${act('demo', '', '#64748b', 'Ingatkan', 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z')}
    </div>
    <div class="center" style="padding:4px 0 12px">
      <button class="btn btn-secondary" data-action="fav" style="width:auto">${S.favorites.has(c.id) ? '★ Hapus Favorit' : '☆ Tandai favorit'}</button>
    </div>
    <div class="info-card">
      ${c.phone ? `<div class="info-row"><div class="info-label">Nomor HP</div><div class="info-value"><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></div></div>` : ''}
      ${c.email ? `<div class="info-row"><div class="info-label">Email</div><div class="info-value"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div></div>` : ''}
      ${tg ? `<div class="info-row"><div class="info-label">Telegram</div><div class="info-value"><a href="${esc(tg)}" target="_blank" rel="noopener">${esc(c.telegram || c.phone)}${c.telegram ? '' : ' <span class="muted-inline">(otomatis dari nomor HP)</span>'}</a></div></div>` : ''}
      ${c.organization ? `<div class="info-row"><div class="info-label">Organisasi</div><div class="info-value">${esc(c.organization)}</div></div>` : ''}
      ${c.address ? `<div class="info-row"><div class="info-label">Alamat</div><div class="info-value">${esc(c.address)}</div></div>` : ''}
      ${c.group ? `<div class="info-row"><div class="info-label">Grup</div><div class="info-value">${esc(c.group)}</div></div>` : ''}
    </div>
    <div style="padding:6px 16px 24px"><button class="btn btn-danger" data-action="delete" style="width:100%">Hapus Kontak</button></div>`;
  },
  add()  { return Views._form(null); },
  edit(p){ return p.id === 'me' ? Views._form('me') : Views._form(S.contacts.find(c => c.id === p.id)); },
  _form(src) {
    const d = src || S.formDraft || {};
    const isMe = src === 'me';
    const v = (k) => esc(isMe ? (S.profile[k] || '') : (d[k] || ''));
    return `<form id="contactForm" class="form-wrap">
      ${(!src && S.formDraft) ? '<div class="draft-note">📇 Field terisi otomatis dari hasil OCR (demo). Silakan koreksi sebelum menyimpan.</div>' : ''}
      <div class="form-group"><label>${isMe ? 'Nama' : 'Nama *'}</label><input name="name" ${isMe ? '' : 'required'} value="${v('name')}" /></div>
      <div class="form-group"><label>Nomor HP</label><input name="phone" type="tel" value="${v('phone')}" /></div>
      <div class="form-group"><label>Email</label><input name="email" type="email" value="${v('email')}" /></div>
      ${isMe ? '' : `<div class="form-group"><label>Telegram (username, opsional)</label><input name="telegram" placeholder="@username" value="${v('telegram')}" /><small class="field-hint">Kosongkan → tombol Telegram otomatis memakai nomor HP (t.me/+62…).</small></div>`}
      ${isMe ? '' : `<div class="form-group"><label>Organisasi</label><input name="organization" value="${v('organization')}" /><small class="field-hint">Tampil di daftar kontak untuk membedakan nama sama.</small></div>`}
      ${isMe ? '' : `<div class="form-group"><label>Alamat</label><textarea name="address" rows="2">${v('address')}</textarea></div>`}
      ${isMe ? '' : `<div class="form-group"><label>Grup</label><input name="group" list="groupList" value="${v('group')}" /><datalist id="groupList">${S.groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>`}
      <div class="form-group"><label>Foto</label><input name="photo" type="file" accept="image/*" />${d.photo ? `<div style="margin-top:8px"><img src="${d.photo}" style="width:84px;height:84px;object-fit:cover;border-radius:50%"></div>` : ''}</div>
      <button type="submit" class="btn btn-primary">Simpan</button>
      <button type="button" class="btn btn-secondary" style="width:100%;margin-top:8px" data-action="cancel">Batal</button>
    </form>`;
  },
  scan() {
    return `<div class="scan-wrap">
      <div class="scan-preview" id="scanPreview">📇<span>Belum ada gambar — kartu akan muncul di sini</span></div>
      <div class="scan-status" id="scanStatus">Foto atau pilih gambar kartu nama — OCR akan mengisi field otomatis.</div>
      <button class="btn btn-primary" data-action="scanPick">Ambil / Pilih Foto Kartu</button>
    </div>`;
  },
  settings() {
    const row = (a, icon, title, desc, extra = '') => `<li class="menu-item" ${a ? `data-action="${a}"` : ''}><svg viewBox="0 0 24 24"><path fill="currentColor" d="${icon}"/></svg><div>${title}${desc ? `<span class="desc">${desc}</span>` : ''}</div>${extra}</li>`;
    return `<ul class="menu-list">
      ${row('toggleDark', 'M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8A9.06 9.06 0 0 0 12 3z', '🌙 Mode Gelap', '', `<span class="muted">${S.dark ? '✓' : ''}</span>`)}
      ${row('install', 'M17 1.01L7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10v14z', '📲 Pasang Aplikasi', 'install')}
      ${row('export', 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z', '📤 Ekspor semua (.vcf)', 'unduh')}
      ${row('import', 'M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z', '📥 Impor dari file (.vcf)', 'pilih file')}
      ${row('seed', 'M17.65 6.35A7.95 7.95 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z', '♻️ Muat ulang data contoh', 'reset')}
      ${row('reset', 'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z', '🗑️ Hapus SEMUA data', 'kontak, favorit, grup, profil').replace('class="menu-item"', 'class="menu-item danger"')}
      ${row('about', 'M11 7h2v2h-2V7zm0 4h2v6h-2v-6zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z', 'ℹ️ Tentang aplikasi', 'info')}
      ${row('', 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z', '🛰️ Service Worker', '', '<span class="muted" data-sw-status>—</span>')}
      ${row('', 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z', 'ℹ️ Versi', '', '<span class="muted">1.3.0</span>')}
    </ul>`;
  },
};

/* ---------- Bind per-view ---------- */
const BIND = {
  kontak() { updateKontakList(); },   // listener search sudah global (delegation)
  add()    { bindForm(null); S.formDraft = null; },
  edit(p)  { bindForm(p.id); },
};
function bindForm(id) {
  $('#contactForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const data = {};
    ['name','phone','email','telegram','organization','address','group'].forEach(k => {
      const val = fd.get(k);
      if (val !== null) data[k] = String(val).trim();
    });
    const file = fd.get('photo');
    const finish = (photo) => {
      if (photo) data.photo = photo;
      if (id === 'me') {
        Object.assign(S.profile, data);
        toast('Profil disimpan'); DB.save(); Router.go('me');
      } else if (id) {
        const c = S.contacts.find(x => x.id === id);
        if (c) Object.assign(c, data);
        if (data.group && !S.groups.includes(data.group)) S.groups.push(data.group);
        toast('Kontak diperbarui'); DB.save(); Router.go('detail', { id });
      } else {
        S.contacts.push({ id: uid(), ...data });
        if (data.group && !S.groups.includes(data.group)) S.groups.push(data.group);
        toast('Kontak ditambahkan'); DB.save(); Router.go('kontak');
      }
    };
    if (file && file.size) { const r = new FileReader(); r.onload = () => finish(r.result); r.readAsDataURL(file); }
    else finish(null);
  });
}

/* ---------- vCard dengan dukungan foto ---------- */
const VCard = {
  parse(text) {
    const out = [];
    for (const block of text.split(/END:VCARD/i)) {
      if (!/BEGIN:VCARD/i.test(block)) continue;
      const c = { id: uid() };
      let cont = '';
      for (const raw of block.split(/\r?\n/)) {
        if (!raw.trim()) continue;
        if (/^\s/.test(raw)) { cont += raw.replace(/\s/g, ''); continue; }
        const i = raw.indexOf(':');
        if (i < 0) continue;
        const key = raw.slice(0, i).toUpperCase(), val = raw.slice(i + 1);
        if (key.startsWith('FN')) c.name = val.trim();
        else if (key.startsWith('N') && !c.name) c.name = val.split(';').filter(Boolean).join(' ');
        else if (key.startsWith('TEL')) c.phone = val.replace(/[^+\d]/g, '');
        else if (key.startsWith('EMAIL')) c.email = val.trim();
        else if (key.startsWith('ORG')) c.organization = val.split(';')[0];
        else if (key.startsWith('ADR')) c.address = val.split(';').filter(Boolean).join(', ');
        else if (key.startsWith('PHOTO')) c.photo = this.photo(key, val, cont);
        cont = '';
      }
      if (c.name) out.push(c);
    }
    return out;
  },
  photo(key, val, cont) {
    const clean = (s) => s.replace(/\s/g, '');
    if (val.startsWith('data:')) return val;
    if (/ENCODING=(B|BASE64)/.test(key)) {
      const type = /TYPE=PNG/.test(key) ? 'png' : /TYPE=GIF/.test(key) ? 'gif' : 'jpeg';
      return `data:image/${type};base64,` + clean(val) + clean(cont || '');
    }
    if (/VALUE=URI/.test(key)) return val.trim();
    if (clean(val).length > 120 && /^[A-Za-z0-9+/=]+$/.test(clean(val))) return 'data:image/jpeg;base64,' + clean(val);
    return null;
  },
  exportAll() {
    if (!S.contacts.length) return toast('Tidak ada kontak untuk diekspor');
    const body = S.contacts.map(c => {
      let v = 'BEGIN:VCARD\r\nVERSION:3.0\r\n' + `FN:${c.name || ''}\r\n`;
      if (c.phone) v += `TEL;TYPE=CELL:${c.phone}\r\n`;
      if (c.email) v += `EMAIL:${c.email}\r\n`;
      if (c.organization) v += `ORG:${c.organization}\r\n`;
      if (c.address) v += `ADR;TYPE=HOME:;;${c.address.replace(/,/g, ';')}\r\n`;
      if (c.group) v += `NOTE:Grup ${c.group}\r\n`;
      if (c.photo && c.photo.startsWith('data:image/')) {
        const [meta, b64] = c.photo.split(',');
        v += `PHOTO;ENCODING=b;TYPE=${meta.includes('png') ? 'PNG' : 'JPEG'}:${b64}\r\n`;
      }
      return v + 'END:VCARD\r\n';
    }).join('');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/vcard' }));
    a.download = `kontak_${new Date().toISOString().slice(0, 10)}.vcf`;
    a.click(); URL.revokeObjectURL(a.href);
    toast(S.contacts.length + ' kontak diekspor');
  },
  import(file) {
    const r = new FileReader();
    r.onload = () => {
      const list = this.parse(r.result);
      if (!list.length) return toast('Tidak ada kontak valid di file');
      S.contacts.push(...list);
      list.forEach(c => { if (c.group && !S.groups.includes(c.group)) S.groups.push(c.group); });
      DB.save(); toast(list.length + ' kontak diimpor');
      Router.render(S.view, S.params);
    };
    r.readAsText(file);
  },
};

/* ---------- OCR & Sinkron (demo) ---------- */
const OCR_POOL = [
  { name: 'Rina Kartika',  phone: '+6281345678901', email: 'rina.kartika@contoh.id', organization: 'CV Semangat Jaya' },
  { name: 'Andi Prasetyo', phone: '+6282298765432', email: 'andi.p@contoh.id',       organization: 'PT Karya Kita' },
  { name: 'Maya Anggraini',phone: '+6285712349876', email: 'maya.a@contoh.id',       organization: 'Studio Maya' },
];
function syncDemo(provider) {
  const add = [
    { name: 'Harto Wijaya',  phone: '+628111222333' },
    { name: 'Lia Mamanding', phone: '+628444555666' },
  ].map(c => ({ id: uid(), ...c, group: 'Sinkron ' + provider }));
  S.contacts.push(...add);
  if (!S.groups.includes(add[0].group)) S.groups.push(add[0].group);
  DB.save();
  return add.length;
}

/* ---------- Actions ---------- */
const Actions = {
  openAdd: () => Modal.show('Tambah Kontak', `
    <ul class="menu-list">
      <li class="menu-item" data-action="addManual"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg><div>Isi Manual<span class="desc">Ketik nama, nomor, email sendiri</span></div></li>
      <li class="menu-item" data-action="import"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z"/></svg><div>Impor dari File<span class="desc">.vcf / vCard dari perangkat lain</span></div></li>
      <li class="menu-item" data-action="addScan"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 4h6V2H2v8h2V4zm16 0v6h2V2h-8v2h6zM4 20v-6H2v8h8v-2H4zm16 0h-6v2h8v-8h-2v6z"/></svg><div>Scan Kartu Nama<span class="desc">OCR otomatis isi field (demo)</span></div></li>
      <li class="menu-item" data-action="sync"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg><div>Sinkron dari Akun<span class="desc">Google, iCloud, Exchange (demo)</span></div></li>
    </ul>`),
  addManual: () => { Modal.hide(); Router.go('add'); },
  addScan:   () => { Modal.hide(); Router.go('scan'); },
  import:    () => { Modal.hide(); $('#importFile').click(); },
  export:    () => VCard.exportAll(),
  sortToggle:() => { S.sortAsc = !S.sortAsc; updateKontakList(); },
  openGroup: (el) => Router.go('grup-detail', { id: el.dataset.value }),
  newGroup:  () => { const g = prompt('Nama grup baru:'); if (g && g.trim() && !S.groups.includes(g.trim())) { S.groups.push(g.trim()); DB.save(); Router.render('grup'); } },
  call:      (el) => { location.href = 'tel:' + el.dataset.value; },
  wa:        (el) => window.open('https://wa.me/' + el.dataset.value.replace(/\D/g, ''), '_blank'),
  telegram:  (el) => window.open(el.dataset.value, '_blank'),
  video:     ()   => window.open('https://meet.google.com/new', '_blank'),
  demo:      ()   => toast('Fitur demo (MVP)'),
  fav:       ()   => { const id = S.params.id; S.favorites.has(id) ? S.favorites.delete(id) : S.favorites.add(id); DB.save(); toast(S.favorites.has(id) ? 'Ditandai favorit' : 'Dihapus dari favorit'); Router.render('detail', S.params); },
  delete:    ()   => { if (!confirm('Hapus kontak ini?')) return; S.contacts = S.contacts.filter(c => c.id !== S.params.id); S.favorites.delete(S.params.id); DB.save(); toast('Kontak dihapus'); Router.go('kontak'); },
  cancel:    ()   => history.back(),
  editProfile:()  => Router.go('edit', { id: 'me' }),
  openSettings:() => Router.go('settings'),
  toggleDark:()   => { S.dark = !S.dark; localStorage.setItem('darkMode', S.dark); document.body.classList.toggle('dark', S.dark); Router.render(S.view, S.params); },
  install:   async () => {
    if (S.deferred) { S.deferred.prompt(); const r = await S.deferred.userChoice; toast(r.outcome === 'accepted' ? 'Aplikasi dipasang' : 'Dibatalkan'); S.deferred = null; }
    else toast('Tip: menu browser → "Add to Home Screen". Di iPhone: Share → "Add to Home Screen".');
  },
  sync:      () => Modal.show('Sinkron dari Akun', `
    <p style="padding:0 20px 10px;font-size:13px;color:var(--text-muted)">Simulasi penarikan kontak dari akun cloud.</p>
    <ul class="menu-list">
      <li class="menu-item" data-action="syncPick" data-value="Google"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z"/></svg>Google</li>
      <li class="menu-item" data-action="syncPick" data-value="iCloud"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19.35 10.04A7.49 7.49 0 0 0 12 4C9.11 4 6.6 5.64 5.35 8.04A5.994 5.994 0 0 0 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96z"/></svg>iCloud</li>
      <li class="menu-item" data-action="syncPick" data-value="Exchange"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z"/></svg>Exchange</li>
    </ul>`),
  syncPick:  (el) => {
    const p = el.dataset.value;
    Modal.show('Sinkron dari Akun', `<div class="spinner"></div><p class="center">Menghubungkan ke ${esc(p)}…</p>`);
    setTimeout(() => { const n = syncDemo(p); Modal.forceHide(); toast(n + ' kontak disinkron (demo)'); Router.render(S.view, S.params); }, 1100);
  },
  scanPick:  () => $('#scanFile').click(),
  seed:      () => { if (!confirm('Ganti semua data dengan data contoh?')) return; seed(); toast('Data contoh dimuat'); Router.go('kontak'); },
  reset:     () => Modal.show('Hapus Semua Data', `
    <p style="padding:0 20px 16px;font-size:14px">Semua kontak, favorit, grup, dan profil akan dihapus permanen dari perangkat ini.</p>
    <div class="row" style="padding:0 20px">
      <button class="btn btn-secondary" style="flex:1" data-close-modal>Batal</button>
      <button class="btn btn-danger" style="flex:1" data-action="resetYes">Ya, Hapus</button>
    </div>`),
  resetYes:  () => { DB.wipe(); DB.save(); localStorage.setItem('kontak_seeded', '1'); Modal.forceHide(); toast('Semua data dihapus'); Router.go('kontak'); },
  about:     () => Modal.show('Tentang Kontak', `
    <div style="padding:0 20px;font-size:14px;line-height:1.6;color:var(--text-muted)">
      <p style="color:var(--text);font-weight:600;margin-bottom:8px">Kontak v1.3.0</p>
      <p>Prototype PWA aplikasi kontak. Semua data disimpan di localStorage perangkatmu — tidak dikirim ke server mana pun.</p>
      <p style="margin-top:8px">Fitur Scan Kartu Nama dan Sinkron Akun adalah simulasi untuk keperluan MVP.</p>
      <p style="margin-top:12px;font-size:12px">Service Worker: <span data-sw-status>—</span> · © 2026</p>
    </div>`),
};

/* ---------- Delegasi klik global ---------- */
document.addEventListener('click', (e) => {
  if (e.target.id === 'modal' || e.target.closest('[data-close-modal]')) { Modal.hide(); return; }
  const act = e.target.closest('[data-action]');
  if (act) { e.preventDefault(); const fn = Actions[act.dataset.action]; if (fn) fn(act); return; }
  const op = e.target.closest('[data-open]');
  if (op) { Router.go('detail', { id: op.dataset.open }); return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { Router.go(tb.dataset.tab); return; }
});
$('#btnBack').addEventListener('click', () => history.back());
$('#btnEdit').addEventListener('click', () => Router.go('edit', { id: S.params.id }));
$('#btnMore').addEventListener('click', () => Router.go('settings'));

/* File inputs */
$('#importFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) VCard.import(f); e.target.value = ''; });
$('#scanFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    const pv = $('#scanPreview'), st = $('#scanStatus');
    if (pv) pv.innerHTML = `<img src="${r.result}" alt="">`;
    if (st) st.innerHTML = '<div class="spinner" style="margin:0 auto 6px"></div>Mendeteksi kartu…';
    setTimeout(() => {
      S.formDraft = OCR_POOL[Math.floor(Math.random() * OCR_POOL.length)];
      toast('OCR selesai (demo) — periksa hasil isian');
      Router.go('add');
    }, 1300);
  };
  r.readAsDataURL(f);
});

/* Install prompt & SW status */
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.deferred = e; });
if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(() => { S.swStatus = 'aktif ✓'; $$('[data-sw-status]').forEach(el => el.textContent = S.swStatus); });

/* ---------- Init ---------- */
document.body.classList.toggle('dark', S.dark);
DB.load();
if (!localStorage.getItem('kontak_seeded')) { seed(); localStorage.setItem('kontak_seeded', '1'); }
const st0 = parseHash();
history.replaceState(st0, '');
Router.render(st0.view, st0.params);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
})();