// Story Trail offline support. Network first, so a new version is picked up as soon as the player is online;
// the cache is the fallback when offline. To release an update: change VERSION here, VERSION in app.js,
// and the ?v= numbers in index.html so all three agree.
var VERSION = 'story-trail-1.2';
var CACHE = VERSION;
var ASSETS = [
  './',
  'index.html',
  'style.css?v=1.2',
  'app.js?v=1.2',
  'trails.js?v=1.2',
  'manifest.json',
  'icon-192.png',
  'icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }));
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(e.request)
        .then(function (hit) { return hit || caches.match(e.request, { ignoreSearch: true }); })
        .then(function (hit) { return hit || caches.match('index.html'); });
    })
  );
});
