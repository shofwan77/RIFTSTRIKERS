const CACHE_NAME = 'rift-strikers-pkg-v13';
// Aset besar (karakter, arena, animasi) disimpan terpisah supaya tidak terhapus saat update kode.
// Naikkan angkanya HANYA kalau isi file aset diganti tapi namanya tetap sama.
const ASSET_CACHE = 'rift-strikers-assets-v1';
const isAsset = (url) => /\/(assets|env)\//.test(new URL(url, self.location.href).pathname);
const cacheFor = (url) => caches.open(isAsset(url) ? ASSET_CACHE : CACHE_NAME);

// Buang tanda "redirected" (Cloudflare mengalihkan /play.html ke /play),
// karena browser menolak respons seperti itu untuk membuka halaman.
async function bersihkan(res) {
  if (!res || !res.redirected) return res;
  return new Response(await res.blob(), {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  });
}

// Kumpulkan path aset penting dari konfigurasi game
const CORE_ASSETS = [
  './',
  './index.html',
  './play.html',
  './manifest.json',
  './style.css',
  './persona.css',
  './script.js',
  './persona.js',
  './arcade.js',
  './audio.js',
  './fx.js',
  './progress.js',
  './voice-dialogues.js',
  './assets/splash.jpg',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-1024.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(CORE_ASSETS.map(async (url) => {
        const res = await fetch(url, { cache: 'reload' });
        if (!res.ok) throw new Error(`Gagal memuat ${url}: ${res.status}`);
        await cache.put(url, await bersihkan(res));
      }))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== ASSET_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Terima perintah pre-download paket dari layar tunggu awal
self.addEventListener('message', (event) => {
  if (event.data?.type === 'PREFETCH_URLS' && Array.isArray(event.data.urls)) {
    const urls = event.data.urls;
    event.waitUntil((async () => {
      let done = 0;
      for (const url of urls) {
        try {
          const cache = await cacheFor(url);
          const cached = await cache.match(url);
          if (!cached) {
            const res = await fetch(url);
            if (res.ok) await cache.put(url, await bersihkan(res));
          }
        } catch (e) {
          // Lewati file opsional yang tidak ada agar tidak memblokir seluruh proses
        }
        done++;
        const clients = await self.clients.matchAll();
        for (const client of clients) {
          client.postMessage({ type: 'PREFETCH_PROGRESS', done, total: urls.length });
        }
      }
      const clients = await self.clients.matchAll();
      for (const client of clients) {
        client.postMessage({ type: 'PREFETCH_DONE', done, total: urls.length });
      }
    })());
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return bersihkan(cached);
      return fetch(req).then((res) => {
        if (res.ok && isAsset(req.url)) {
          const copy = res.clone();
          caches.open(ASSET_CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});