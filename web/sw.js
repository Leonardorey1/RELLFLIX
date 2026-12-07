// Red primero: siempre intenta la versión más nueva; usa la copia guardada solo sin conexión.
const C = 'reelflix-cache';
const FILES = ['./', './index.html', './app.js', './wallet.js', './config.js', './propias.js', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  if (e.request.headers.has('range') || /\/media\//.test(e.request.url)) return;   // videos: directo de la red
  e.respondWith(
    fetch(e.request, {cache: 'no-cache'})
      .then(r => { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});
