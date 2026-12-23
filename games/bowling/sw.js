// sw.js — offline support. Network first, so a refresh always gets the newest
// build when you are online; the cached copy is only used when the network fails.
const CACHE = 'pinkings-v4';
const SHELL = [
  './', 'index.html', 'lanes.html', 'pizza.html', 'arcade.html',
  'main.css', 'style.css', 'mini.css', 'px/ui.css',
  'px/px.js', 'px/chars.js', 'px/icons.js', 'px/world.js', 'px/ui.js', 'px/mini.js',
  'audio.js', 'league.js', 'achievements.js', 'story.js', 'journal.js', 'claw.js', 'main.js', 'game.js', 'scene3d.js', 'pizza.js', 'arcade.js',
  'vendor/three.min.js', 'vendor/cannon.min.js',
  'px/fonts/pixelify-sans-latin-400-normal.woff2', 'px/fonts/pixelify-sans-latin-600-normal.woff2',
  'px/fonts/pixelify-sans-latin-700-normal.woff2', 'px/fonts/press-start-2p-latin-400-normal.woff2',
  'icons/icon-192.png', 'manifest.webmanifest',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
