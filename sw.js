// تليفزيون محمود أبو المجد — Service Worker
const VERSION = 'mjd-tv-v1.1.0';
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/app.js', './js/config.js', './js/data.js', './js/map.js', './js/player.js',
  './js/store.js', './js/ui.js', './js/epg.js', './vendor/hls.min.js',
  './data/tv.json', './data/countries.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/logo-256.png', './icons/station-fallback.svg',
];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map((u) => cache.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION && k !== 'mjd-tv-epg').map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw e;
  }
}
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
  return res;
}
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try { return await networkFirst(req, VERSION + '-html'); }
      catch (_) {
        const cache = await caches.open(VERSION);
        return (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  if (url.origin === self.location.origin) {
    if (/\/vendor\/|\/icons\/|styles\.css/.test(url.pathname)) { event.respondWith(cacheFirst(req, VERSION)); return; }
    if (/\/data\//.test(url.pathname)) { event.respondWith(networkFirst(req, VERSION)); return; }
    event.respondWith(networkFirst(req, VERSION));
    return;
  }
  if (req.destination === 'image' || /leaflet|fonts\.g|flagcdn/.test(url.hostname)) {
    event.respondWith(cacheFirst(req, VERSION + '-ext'));
  }
});
