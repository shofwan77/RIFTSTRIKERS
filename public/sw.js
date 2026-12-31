// ============================================================
// RIFT STRIKERS 3D - Service Worker (Pass-Through / Tanpa Offline)
// ============================================================
// Tujuan:
// - Memenuhi syarat PWA agar tombol "Install App" muncul.
// - TIDAK melakukan caching aset game.
// - Semua request langsung ke jaringan, jadi game selalu
//   memuat versi terbaru dari cloud dan tidak membebani storage.
// ============================================================

const SW_VERSION = 'rift-strikers-v1';

// 1. Install: langsung aktif tanpa menunggu cache
self.addEventListener('install', (event) => {
  console.log('[SW] Install:', SW_VERSION);
  self.skipWaiting();
});

// 2. Activate: bersihkan cache lama (jika sebelumnya pernah ada)
self.addEventListener('activate', (event) => {
  console.log('[SW] Activate:', SW_VERSION);
  event.waitUntil(
    caches.keys()
      .then((keys) => {
        return Promise.all(
          keys.map((key) => {
            console.log('[SW] Hapus cache lama:', key);
            return caches.delete(key);
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

// 3. Fetch: pass-through ke jaringan
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Hanya tangani request GET. Request lain (POST, WebSocket upgrade, dll)
  // biarkan browser menanganinya sendiri.
  if (req.method !== 'GET') return;

  // Jangan ganggu request lintas-origin (CDN Three.js, PeerJS, Google Fonts,
  // API eksternal). Biarkan browser fetch langsung.
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Untuk request same-origin: langsung fetch ke jaringan.
  // Jika gagal (offline), kembalikan response error yang wajar
  // supaya game tidak crash dengan unhandled rejection.
  event.respondWith(
    fetch(req).catch((err) => {
      console.warn('[SW] Fetch gagal (mungkin offline):', req.url, err);
      return new Response(
        'Offline: file tidak tersedia karena game ini butuh koneksi internet.',
        {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        }
      );
    })
  );
});