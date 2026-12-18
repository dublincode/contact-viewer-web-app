/* Kontak PWA — Service Worker (offline-first) */
const VERSION = 'kontak-v1.1.0';
const RUNTIME = 'kontak-runtime-' + VERSION;
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-maskable.svg'
];

/* Precache aset inti saat install — tahan jika ada ikon yang belum tersedia */
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((cache) =>
        Promise.all(
          CORE.map((url) =>
            fetch(new Request(url, { cache: 'reload' }))
              .then((res) => {
                if (res && res.ok) return cache.put(url, res.clone());
              })
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

/* Bersihkan cache versi lama saat aktif */
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k !== VERSION && k !== RUNTIME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* --- Request satu origin --- */
  if (url.origin === self.location.origin) {
    /* Navigasi: network-first, fallback cache (offline shell) */
    if (req.mode === 'navigate') {
      e.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const cp = res.clone();
              caches.open(VERSION).then((c) => c.put('./index.html', cp));
            }
            return res;
          })
          .catch(() =>
            caches.match('./index.html').then((r) => r || caches.match('./'))
          )
      );
      return;
    }

    /* Aset statis: cache-first */
    e.respondWith(
      caches.match(req).then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const cp = res.clone();
            caches.open(VERSION).then((c) => c.put(req, cp));
          }
          return res;
        });
      })
    );
    return;
  }

  /* --- Font Google: stale-while-revalidate --- */
  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    e.respondWith(
      caches.open(RUNTIME).then((c) =>
        c.match(req).then((hit) => {
          const net = fetch(req)
            .then((res) => {
              if (res && res.ok) c.put(req, res.clone());
              return res;
            })
            .catch(() => hit);
          return hit || net;
        })
      )
    );
  }
});