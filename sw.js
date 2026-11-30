const CACHE_NAME = 'afm-wc27-v12.6-799289fd71';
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

  const cacheKey = req.mode === 'navigate' ? './index.html' : req;
  const fetchReq = req.mode === 'navigate' ? './index.html' : req;

  event.respondWith(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.match(cacheKey, { ignoreSearch: true }).then((cached) => {
        const networkFetch = fetch(fetchReq).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            cache.put(cacheKey, res.clone());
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
