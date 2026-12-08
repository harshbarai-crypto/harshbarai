// AFM WC 27 · sw.js · v13.0.0
const CACHE_NAME = 'afm-wc27-v12.6-55083ee6b4';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // v12.8.12: page loads (navigate) are NETWORK-FIRST, so the first open after a deploy gets the new index.html
  // that matches the new Apps Script backend. A 200 refreshes the cache; offline / slow network (>4s) falls back
  // to the cached copy.
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        const network = fetch(req, { cache: 'no-store' }).then((res) => {
          if (res && res.ok && res.type === 'basic') cache.put('./index.html', res.clone());
          return res;
        });
        const timeout = new Promise((resolve) => setTimeout(resolve, 4000, null));
        return Promise.race([network.catch(() => null), timeout]).then((res) => {
          if (res && res.ok) return res;
          return cache.match('./index.html').then((cached) => cached || network.catch(() => cached));
        });
      })
    );
    return;
  }

  // Static files (icon, manifest): cache-first, refreshed in the background
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(req, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            cache.put(req, res.clone());
          }
          return res;
        });

        if (cached) {
          event.waitUntil(networkFetch.catch(() => {}));
          return cached;
        }
        return networkFetch.catch(() => cache.match('./index.html'));
      });
    })
  );
});
