/* ============================================================
   Kontak PWA — Main Application
   Fitur: offline-first, routing, vCard import/export, OCR dummy
   ============================================================ */

(() => {
  'use strict';

  // ===== STATE =====
  const STATE = {
    contacts: [],
    favorites: new Set(),
    groups: [],
    view: 'list',        // list | detail | add | edit | settings
    currentId: null,
    searchQuery: '',
    darkMode: localStorage.getItem('darkMode') === 'true',
  };

  // ===== UTILS =====
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const escapeHtml = (s) => String(s ?? '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#039;');

  const toast = (msg, ms = 2200) => {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.add('hidden'), ms);
  };

  // ===== STORAGE =====
  const Storage = {
    load() {
      try {
        const data = JSON.parse(localStorage.getItem('kontak_data') || '{}');
        STATE.contacts = data.contacts || [];
        STATE.favorites = new Set(data.favorites || []);
        STATE.groups = data.groups || [];
      } catch { STATE.contacts = []; }
    },
    save() {
      localStorage.setItem('kontak_data', JSON.stringify({
        contacts: STATE.contacts,
        favorites: [...STATE.favorites],
        groups: STATE.groups,
      }));
    },
    reset() {
      localStorage.removeItem('kontak_data');
      STATE.contacts = [];
      STATE.favorites.clear();
      STATE.groups = [];
    }
  };

  // ===== SAMPLE DATA =====
  const seedSample = () => {
    if (STATE.contacts.length) return;
    STATE.contacts = [
      { id: uid(), name: 'Budi Santoso', phone: '+6281234567890', email: 'budi@mail.com', telegram: 'budisantoso', favorite: true },
      { id: uid(), name: 'Siti Aminah', phone: '+6282198765432', email: 'siti@mail.com', group: 'Keluarga' },
      { id: uid(), name: 'Ahmad Rizki', phone: '+6285678901234', telegram: '+6285678901234' },
      { id: uid(), name: 'Dewi Lestari', phone: '+6287812345678', email: 'dewi@mail.com', organization: 'PT Maju' },
    ];
    STATE.favorites = new Set(STATE.contacts.filter(c => c.favorite).map(c => c.id));
    Storage.save();
  };

  // ===== ROUTING (FIX #1: Back button Android) =====
  const Router = {
    go(view, params = {}) {
      const url = new URL(window.location);
      url.hash = view === 'list' ? '' : `#${view}/${params.id || ''}`;
      history.pushState({ view, params }, '', url);
      this.render(view, params);
    },
    back() {
      if (STATE.view !== 'list') {
        history.back(); // trigger popstate
      } else {
        // Di halaman list, biarkan default (keluar app)
      }
    },
    init() {
      window.addEventListener('popstate', (e) => {
        const hash = location.hash.replace('#', '');
        if (!hash) {
          this.render('list');
        } else {
          const [view, id] = hash.split('/');
          this.render(view, { id });
        }
      });

      // Tangkap back button Android via hashchange
      window.addEventListener('hashchange', () => {
        const hash = location.hash.replace('#', '');
        if (!hash && STATE.view !== 'list') {
          this.render('list');
        }
      });

      // Initial route
      const hash = location.hash.replace('#', '');
      if (hash) {
        const [view, id] = hash.split('/');
        this.render(view, { id });
      } else {
        this.render('list');
      }
    },
    render(view, params = {}) {
      STATE.view = view;
      STATE.currentId = params.id || null;

      // Update UI topbar
      $('#btnBack').classList.toggle('hidden', view === 'list');
      $('#btnEdit').classList.toggle('hidden', view !== 'detail');
      $('#pageTitle').textContent = {
        list: 'Kontak',
        detail: 'Detail Kontak',
        add: 'Tambah Kontak',
        edit: 'Edit Kontak',
        settings: 'Pengaturan',
      }[view] || 'Kontak';
      $('#fab').classList.toggle('hidden', view !== 'list');

      const app = $('#app');
      switch (view) {
        case 'list':    app.innerHTML = Views.list(); break;
        case 'detail':  app.innerHTML = Views.detail(params.id); break;
        case 'add':     app.innerHTML = Views.form(); break;
        case 'edit':    app.innerHTML = Views.form(params.id); break;
        case 'settings':app.innerHTML = Views.settings(); break;
        default:        app.innerHTML = Views.list();
      }
      Views.bindEvents(view, params);
    }
  };

  // ===== VIEWS =====
  const Views = {
    list() {
      const filtered = STATE.contacts
        .filter(c => {
          if (!STATE.searchQuery) return true;
          const q = STATE.searchQuery.toLowerCase();
          return (c.name||'').toLowerCase().includes(q)
              || (c.phone||'').includes(q)
              || (c.email||'').toLowerCase().includes(q);
        })
        .sort((a,b) => (a.name||'').localeCompare(b.name||''));

      if (!filtered.length) {
        return `
          <div class="search-box">
            <input id="searchInput" type="search" placeholder="Cari kontak..." value="${escapeHtml(STATE.searchQuery)}" />
          </div>
          <div class="empty-state">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
            <p>Belum ada kontak</p>
            <p style="font-size:13px;margin-top:8px">Ketuk tombol + untuk menambah</p>
          </div>`;
      }

      const items = filtered.map(c => {
        const initial = (c.name || '?').trim().charAt(0).toUpperCase();
        const photo = c.photo ? `<img src="${c.photo}" alt="">` : initial;
        return `
          <li class="contact-item" data-id="${c.id}">
            <div class="avatar">${photo}</div>
            <div class="contact-info">
              <div class="contact-name">${escapeHtml(c.name || 'Tanpa Nama')}</div>
              <div class="contact-phone">${escapeHtml(c.phone || '—')}</div>
            </div>
          </li>`;
      }).join('');

      return `
        <div class="search-box">
          <input id="searchInput" type="search" placeholder="Cari kontak..." value="${escapeHtml(STATE.searchQuery)}" />
        </div>
        <ul class="contact-list">${items}</ul>`;
    },

    detail(id) {
      const c = STATE.contacts.find(x => x.id === id);
      if (!c) return '<div class="empty-state"><p>Kontak tidak ditemukan</p></div>';

      const initial = (c.name || '?').trim().charAt(0).toUpperCase();
      const photo = c.photo ? `<img src="${c.photo}" alt="">` : initial;
      const isFav = STATE.favorites.has(c.id);

      // FIX #4: Telegram link support nomor & username
      const telegramLink = this.buildTelegramLink(c.telegram);

      return `
        <div class="detail-header">
          <div class="detail-avatar">${photo}</div>
          <div class="detail-name">${escapeHtml(c.name || 'Tanpa Nama')}</div>
          ${c.organization ? `<div style="color:var(--text-muted);margin-top:4px">${escapeHtml(c.organization)}</div>` : ''}
        </div>

        <div class="action-row">
          ${c.phone ? `
            <button class="action-btn" data-action="call" data-value="${escapeHtml(c.phone)}">
              <div class="action-icon" style="color:#0f766e">
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24 11.36 11.36 0 0 0 3.58.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1 11.36 11.36 0 0 0 .57 3.58 1 1 0 0 1-.25 1.01l-2.2 2.2z"/></svg>
              </div>
              Telepon
            </button>` : ''}
          ${c.phone ? `
            <button class="action-btn" data-action="wa" data-value="${escapeHtml(c.phone)}">
              <div class="action-icon" style="color:#25D366">
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.22 3.08.15.2 2.1 3.21 5.08 4.5.71.31 1.26.49 1.69.63.71.22 1.35.19 1.86.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.86 9.86 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2z"/></svg>
              </div>
              WhatsApp
            </button>` : ''}
          ${telegramLink ? `
            <button class="action-btn" data-action="telegram" data-value="${escapeHtml(telegramLink)}">
              <div class="action-icon" style="color:#0088cc">
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/></svg>
              </div>
              Telegram
            </button>` : ''}
          ${c.phone ? `
            <button class="action-btn" data-action="video" data-value="${escapeHtml(c.phone)}">
              <div class="action-icon" style="color:#ea4335">
                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z"/></svg>
              </div>
              Video
            </button>` : ''}
        </div>

        <div style="text-align:center;margin-bottom:16px">
          <button class="btn btn-secondary" data-action="fav" style="width:auto;display:inline-flex;align-items:center;gap:6px">
            ${isFav ? '★ Hapus Favorit' : '☆ Tandai Favorit'}
          </button>
        </div>

        <div class="info-card">
          ${c.phone ? `<div class="info-row"><div class="info-label">Nomor HP</div><div class="info-value"><a href="tel:${escapeHtml(c.phone)}">${escapeHtml(c.phone)}</a></div></div>` : ''}
          ${c.email ? `<div class="info-row"><div class="info-label">Email</div><div class="info-value"><a href="mailto:${escapeHtml(c.email)}">${escapeHtml(c.email)}</a></div></div>` : ''}
          ${c.telegram ? `<div class="info-row"><div class="info-label">Telegram</div><div class="info-value"><a href="${escapeHtml(telegramLink)}" target="_blank" rel="noopener">${escapeHtml(c.telegram)}</a></div></div>` : ''}
          ${c.organization ? `<div class="info-row"><div class="info-label">Organisasi</div><div class="info-value">${escapeHtml(c.organization)}</div></div>` : ''}
          ${c.address ? `<div class="info-row"><div class="info-label">Alamat</div><div class="info-value">${escapeHtml(c.address)}</div></div>` : ''}
          ${c.location ? `<div class="info-row"><div class="info-label">Lokasi</div><div class="info-value">${escapeHtml(c.location)}</div></div>` : ''}
          ${c.group ? `<div class="info-row"><div class="info-label">Grup</div><div class="info-value">${escapeHtml(c.group)}</div></div>` : ''}
        </div>

        <div style="padding:16px">
          <button class="btn btn-danger" data-action="delete" style="width:100%">Hapus Kontak</button>
        </div>`;
    },

    // FIX #4: Build Telegram link support nomor & username
    buildTelegramLink(value) {
      if (!value) return '';
      const v = value.trim().replace(/^@/, '');
      // Jika diawali + atau hanya angka (nomor telepon)
      if (/^\+?\d[\d\s\-()]{6,}$/.test(v)) {
        const num = v.replace(/\D/g, '');
        return `https://t.me/+${num}`;
      }
      // Username
      return `https://t.me/${v}`;
    },

    form(editId) {
      const c = editId ? STATE.contacts.find(x => x.id === editId) : {};
      return `
        <form id="contactForm" style="padding:16px">
          <div class="form-group">
            <label>Nama *</label>
            <input name="name" required value="${escapeHtml(c.name||'')}" />
          </div>
          <div class="form-group">
            <label>Nomor HP</label>
            <input name="phone" type="tel" value="${escapeHtml(c.phone||'')}" />
          </div>
          <div class="form-group">
            <label>Email</label>
            <input name="email" type="email" value="${escapeHtml(c.email||'')}" />
          </div>
          <div class="form-group">
            <label>Telegram (username atau nomor)</label>
            <input name="telegram" placeholder="@username atau +628..." value="${escapeHtml(c.telegram||'')}" />
          </div>
          <div class="form-group">
            <label>Organisasi</label>
            <input name="organization" value="${escapeHtml(c.organization||'')}" />
          </div>
          <div class="form-group">
            <label>Alamat</label>
            <textarea name="address" rows="2">${escapeHtml(c.address||'')}</textarea>
          </div>
          <div class="form-group">
            <label>Grup</label>
            <input name="group" value="${escapeHtml(c.group||'')}" list="groupList" />
            <datalist id="groupList">
              ${STATE.groups.map(g => `<option value="${escapeHtml(g)}">`).join('')}
            </datalist>
          </div>
          <div class="form-group">
            <label>Foto</label>
            <input name="photo" type="file" accept="image/*" />
            ${c.photo ? `<img src="${c.photo}" style="max-width:120px;margin-top:8px;border-radius:10px" />` : ''}
          </div>
          <button type="submit" class="btn btn-primary">${editId ? 'Simpan Perubahan' : 'Simpan'}</button>
          ${editId ? `<button type="button" class="btn btn-secondary" style="width:100%;margin-top:8px" data-action="cancel">Batal</button>` : ''}
        </form>`;
    },

    settings() {
      const swStatus = 'serviceWorker' in navigator ? 'Terdaftar' : 'Tidak didukung';
      return `
        <ul class="menu-list">
          <li class="menu-item" data-action="toggleDark">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3a9 9 0 1 0 9 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 0 1-4.4 2.26 5.4 5.4 0 0 1-3.14-9.8A9.06 9.06 0 0 0 12 3z"/></svg>
            <span>Mode Gelap</span>
            <span style="margin-left:auto;color:var(--text-muted)">${STATE.darkMode ? '✓' : ''}</span>
          </li>
          <li class="menu-item" data-action="export">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>
            <span>Ekspor semua (.vcf)</span>
          </li>
          <li class="menu-item" data-action="import">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z"/></svg>
            <span>Impor dari file (.vcf)</span>
          </li>
          <li class="menu-item" data-action="seed">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
            <span>Muat data contoh</span>
          </li>
          <li class="menu-item danger" data-action="reset">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>
            <span>Reset semua data</span>
          </li>
          <li class="menu-item" data-action="about">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11 7h2v2h-2V7zm0 4h2v6h-2v-6zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/></svg>
            <span>Tentang</span>
          </li>
          <li class="menu-item">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/></svg>
            <span>Service Worker</span>
            <span style="margin-left:auto;color:var(--text-muted)">${swStatus}</span>
          </li>
          <li class="menu-item">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>
            <span>Versi</span>
            <span style="margin-left:auto;color:var(--text-muted)">1.1.0</span>
          </li>
        </ul>`;
    },

    bindEvents(view, params) {
      if (view === 'list') {
        $('#searchInput')?.addEventListener('input', (e) => {
          STATE.searchQuery = e.target.value;
          // Re-render hanya list (optimasi)
          $('#app').innerHTML = this.list();
          this.bindEvents('list');
        });
        $$('.contact-item').forEach(el => {
          el.addEventListener('click', () => Router.go('detail', { id: el.dataset.id }));
        });
      }

      if (view === 'detail') {
        $$('.action-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            const value = btn.dataset.value;
            if (action === 'call') window.location.href = `tel:${value}`;
            else if (action === 'wa') window.open(`https://wa.me/${value.replace(/\D/g,'')}`, '_blank');
            else if (action === 'telegram') window.open(value, '_blank');
            else if (action === 'video') window.open(`https://meet.google.com/?hs=1`, '_blank');
            else if (action === 'fav') this.toggleFavorite(params.id);
            else if (action === 'delete') this.deleteContact(params.id);
          });
        });
      }

      if (view === 'add' || view === 'edit') {
        $('#contactForm')?.addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const data = {
            name: fd.get('name')?.trim(),
            phone: fd.get('phone')?.trim(),
            email: fd.get('email')?.trim(),
            telegram: fd.get('telegram')?.trim(),
            organization: fd.get('organization')?.trim(),
            address: fd.get('address')?.trim(),
            group: fd.get('group')?.trim(),
          };
          const photoFile = fd.get('photo');
          const saveContact = (photo) => {
            if (photo) data.photo = photo;
            if (params.id) {
              const idx = STATE.contacts.findIndex(c => c.id === params.id);
              if (idx >= 0) STATE.contacts[idx] = { ...STATE.contacts[idx], ...data };
              toast('Kontak diperbarui');
            } else {
              STATE.contacts.push({ id: uid(), ...data });
              toast('Kontak ditambahkan');
            }
            Storage.save();
            Router.go('list');
          };
          if (photoFile && photoFile.size) {
            const reader = new FileReader();
            reader.onload = () => saveContact(reader.result);
            reader.readAsDataURL(photoFile);
          } else {
            saveContact();
          }
        });
        $('[data-action="cancel"]')?.addEventListener('click', () => {
          if (params.id) Router.go('detail', { id: params.id });
          else Router.go('list');
        });
      }

      if (view === 'settings') {
        $$('[data-action]').forEach(el => {
          el.addEventListener('click', () => {
            const a = el.dataset.action;
            if (a === 'toggleDark') this.toggleDark();
            else if (a === 'export') VCard.exportAll();
            else if (a === 'import') $('#importFile').click();
            else if (a === 'seed') { seedSample(); toast('Data contoh dimuat'); Router.go('list'); }
            else if (a === 'reset') this.confirmReset();
            else if (a === 'about') this.showAbout();
          });
        });
      }
    },

    toggleFavorite(id) {
      if (STATE.favorites.has(id)) STATE.favorites.delete(id);
      else STATE.favorites.add(id);
      Storage.save();
      toast(STATE.favorites.has(id) ? 'Ditambahkan ke favorit' : 'Dihapus dari favorit');
      Router.render('detail', { id });
    },

    deleteContact(id) {
      if (!confirm('Hapus kontak ini?')) return;
      STATE.contacts = STATE.contacts.filter(c => c.id !== id);
      STATE.favorites.delete(id);
      Storage.save();
      toast('Kontak dihapus');
      Router.go('list');
    },

    toggleDark() {
      STATE.darkMode = !STATE.darkMode;
      localStorage.setItem('darkMode', STATE.darkMode);
      document.body.classList.toggle('dark', STATE.darkMode);
      Router.render('settings');
    },

    // FIX #3: Reset data dengan konfirmasi
    confirmReset() {
      Modal.show('Reset Semua Data', `
        <p style="margin-bottom:16px">Tindakan ini akan menghapus <strong>semua kontak</strong> dari perangkat Anda. Data tidak dapat dikembalikan.</p>
        <div style="display:flex;gap:10px">
          <button class="btn btn-secondary" data-close-modal style="flex:1">Batal</button>
          <button class="btn btn-danger" id="confirmResetBtn" style="flex:1">Ya, Hapus Semua</button>
        </div>
      `);
      $('#confirmResetBtn')?.addEventListener('click', () => {
        Storage.reset();
        Modal.hide();
        toast('Semua data dihapus');
        Router.go('list');
      });
    },

    showAbout() {
      Modal.show('Tentang Kontak', `
        <p style="margin-bottom:12px"><strong>Kontak v1.1.0</strong></p>
        <p style="color:var(--text-muted);font-size:14px;line-height:1.6">
          Prototype PWA aplikasi kontak. Semua data disimpan di localStorage perangkat Anda — tidak dikirim ke server mana pun.
        </p>
        <p style="color:var(--text-muted);font-size:14px;margin-top:12px">
          Fitur Scan Kartu Nama dan Sinkron Akun adalah simulasi untuk keperluan MVP.
        </p>
        <p style="color:var(--text-muted);font-size:13px;margin-top:16px">© 2026</p>
      `);
    }
  };

  // ===== MODAL =====
  const Modal = {
    show(title, html) {
      $('#modalTitle').textContent = title;
      $('#modalBody').innerHTML = html;
      $('#modal').classList.remove('hidden');
    },
    hide() { $('#modal').classList.add('hidden'); }
  };

  // ===== VCARD (FIX #5: support foto base64) =====
  const VCard = {
    // Parse vCard 3.0/4.0 dengan foto
    parse(text) {
      const contacts = [];
      const blocks = text.split(/END:VCARD/i).filter(b => /BEGIN:VCARD/i.test(b));
      for (const block of blocks) {
        const lines = block.split(/\r?\n/).filter(l => l.trim());
        const c = { id: uid() };
        for (const line of lines) {
          if (/^BEGIN:VCARD/i.test(line)) continue;
          const [key, ...rest] = line.split(':');
          const value = rest.join(':');
          const k = key.toUpperCase();

          if (k.includes('FN')) c.name = this.decodeQP(value);
          else if (k.includes('TEL')) c.phone = value.replace(/[^+\d]/g, '');
          else if (k.includes('EMAIL')) c.email = value;
          else if (k.includes('ORG')) c.organization = this.decodeQP(value);
          else if (k.includes('ADR')) c.address = this.decodeQP(value.split(';').filter(Boolean).join(', '));
          else if (k.includes('NOTE')) c.note = this.decodeQP(value);
          // FIX #5: handle PHOTO dengan berbagai encoding
          else if (k.includes('PHOTO')) {
            c.photo = this.parsePhoto(key, value);
          }
        }
        if (c.name) contacts.push(c);
      }
      return contacts;
    },

    // FIX #5: Parse PHOTO field (base64, URI, quoted-printable)
    parsePhoto(key, value) {
      const k = key.toUpperCase();
      // Format: PHOTO;ENCODING=b;TYPE=JPEG:base64data
      if (k.includes('ENCODING=B') || k.includes('ENCODING=BASE64')) {
        const type = k.includes('TYPE=PNG') ? 'png' : 'jpeg';
        return `data:image/${type};base64,${value.replace(/\s/g,'')}`;
      }
      // Format: PHOTO:data:image/jpeg;base64,xxx (vCard 4.0)
      if (value.startsWith('data:')) return value;
      // Format: PHOTO;VALUE=URI:https://...
      if (k.includes('VALUE=URI')) return value;
      // Inline base64 tanpa encoding flag (fallback)
      if (/^[A-Za-z0-9+/]+=*$/.test(value.replace(/\s/g,'')) && value.length > 100) {
        return `data:image/jpeg;base64,${value.replace(/\s/g,'')}`;
      }
      return null;
    },

    decodeQP(s) {
      if (!s) return '';
      // Quoted-printable
      return s.replace(/=\r?\n/g,'').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h,16)));
    },

    exportAll() {
      if (!STATE.contacts.length) { toast('Tidak ada kontak'); return; }
      const vcards = STATE.contacts.map(c => {
        let v = 'BEGIN:VCARD\nVERSION:3.0\n';
        v += `FN:${c.name || ''}\n`;
        if (c.phone) v += `TEL;TYPE=CELL:${c.phone}\n`;
        if (c.email) v += `EMAIL:${c.email}\n`;
        if (c.telegram) v += `NOTE:Telegram: ${c.telegram}\n`;
        if (c.organization) v += `ORG:${c.organization}\n`;
        if (c.address) v += `ADR;TYPE=HOME:;;${c.address}\n`;
        // FIX #5: export foto jika ada
        if (c.photo && c.photo.startsWith('data:image/')) {
          const [meta, base64] = c.photo.split(',');
          const type = meta.includes('png') ? 'PNG' : 'JPEG';
          v += `PHOTO;ENCODING=b;TYPE=${type}:${base64}\n`;
        }
        v += 'END:VCARD\n';
        return v;
      }).join('');

      const blob = new Blob([vcards], { type: 'text/vcard' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `kontak_${Date.now()}.vcf`;
      a.click();
      URL.revokeObjectURL(url);
      toast(`${STATE.contacts.length} kontak diekspor`);
    },

    import(file) {
      const reader = new FileReader();
      reader.onload = () => {
        const imported = this.parse(reader.result);
        if (!imported.length) { toast('Tidak ada kontak valid'); return; }
        STATE.contacts.push(...imported);
        Storage.save();
        toast(`${imported.length} kontak diimpor`);
        Router.go('list');
      };
      reader.readAsText(file);
    }
  };

  // ===== GLOBAL EVENTS =====
  $('#btnBack').addEventListener('click', () => Router.back());
  $('#btnEdit').addEventListener('click', () => {
    if (STATE.currentId) Router.go('edit', { id: STATE.currentId });
  });
  $('#btnMore').addEventListener('click', () => Router.go('settings'));
  $('#fab').addEventListener('click', () => Router.go('add'));
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal' || e.target.hasAttribute('data-close-modal')) Modal.hide();
  });

  // Import file handler (hidden input)
  const importInput = document.createElement('input');
  importInput.type = 'file'; importInput.id = 'importFile';
  importInput.accept = '.vcf,text/vcard';
  importInput.style.display = 'none';
  importInput.addEventListener('change', (e) => {
    if (e.target.files[0]) VCard.import(e.target.files[0]);
    e.target.value = '';
  });
  document.body.appendChild(importInput);

  // ===== INIT =====
  document.body.classList.toggle('dark', STATE.darkMode);
  Storage.load();
  seedSample();
  Router.init();

  // Service Worker registration
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();