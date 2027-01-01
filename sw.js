/* Keeps a full copy of the app on the device so it opens without internet.
   VERSION must change whenever an app file changes. tests/offline.test.js checks it and prints the right value. */
const VERSION = '16d4d8b1c4';
const FILES = ['./', 'index.html', 'css/style.css', 'js/engine.js', 'js/themes.js', 'js/app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png'];
const CACHE = 'pickle-bowl-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pickle-bowl-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
