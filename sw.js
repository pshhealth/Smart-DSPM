const CACHE_NAME = 'smart-dspm-static-v2';
const STATIC_ASSETS = ['./index.html', './manifest.json', './icon-512.png'];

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

function isManifestOrIcon(request) {
  const url = new URL(request.url);
  return (
    request.destination === 'manifest' ||
    url.pathname.endsWith('/manifest.json') ||
    url.pathname.endsWith('/icon-512.png')
  );
}

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // ห้าม Cache API, Google Apps Script, ข้อมูลเด็ก หรือ Session
  if (
    request.method !== 'GET' ||
    url.includes('script.google.com') ||
    url.includes('googleusercontent.com')
  ) {
    return;
  }

  // Network-First สำหรับ manifest.json และ icon-512.png เพื่อไม่ให้ติดแคชเก่า
  if (url.origin === self.location.origin && isManifestOrIcon(request)) {
    event.respondWith(
      fetch(new Request(request, { cache: 'no-store' }))
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response && response.ok && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});