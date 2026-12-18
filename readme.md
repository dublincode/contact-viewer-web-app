# Kontak — Prototype PWA (MVP)

Implementasi fungsional dari prototype `kontak.html` sebagai Progressive Web App.

## Fitur
- 4 tab: **Me, Kontak, Favorit, Grup** + layar **Detail Kontak**
- Pencarian, **Filter Grup** (Semua/Keluarga/Kerja/Organisasi/Institusi/Favorit), **Urutkan A→Z / Z→A**
- Detail: 📞 Telepon, WhatsApp, Telegram, Video, **Bagikan (vCard), Blokir, Notif, Ingatkan**
- Tambah kontak: **Isi Manual**, **Impor .vcf** (parser vCard asli, anti-duplikat), **Scan Kartu Nama** (simulasi OCR), **Sinkron Akun** (simulasi Google/iCloud/Exchange)
- Ekspor semua kontak ke `.vcf`, hapus dengan **Urungkan**, mode gelap
- PWA: manifest, ikon (any + maskable), Service Worker offline-first, install prompt
- Data tersimpan di `localStorage` — tanpa server

## Menjalankan
Service Worker butuh `localhost` atau HTTPS:

    npx serve .
    # atau
    python3 -m http.server 8000

Lalu buka http://localhost:8000 (atau port yang sesuai).

## Memasang
- **Desktop / Android**: ikon install di address bar, atau tombol “Pasang Aplikasi”.
- **iOS**: Share → *Add to Home Screen*.

## Catatan
- Ikon memakai SVG (didukung Chromium modern). Untuk kompatibilitas maksimal,
  tambahkan `icon-192.png` & `icon-512.png` lalu daftarkan di manifest.
- Scan OCR & sinkron akun adalah **simulasi** untuk MVP; data contoh bisa
  dimuat ulang lewat Pengaturan → *Muat ulang data contoh*.