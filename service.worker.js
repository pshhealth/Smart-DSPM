const CACHE_NAME = 'dspm-shell-v1';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './assets/css/style.css',
  './assets/js/api.js',
  './assets/js/app.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // ห้าม Cache คำขอ API / ข้อมูลสุขภาพ / CID เด็ดขาด
  if (req.method !== 'GET' || url.hostname.includes('script.google.com') || url.hostname.includes('workers.dev')) {
    return;
  }

  // Cache เฉพาะ Static Assets ของ App Shell
  if (STATIC_ASSETS.some(path => url.pathname.endsWith(path.replace('./', '')))) {
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req))
    );
  }
});
