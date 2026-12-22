const version = '72d54706aacda56f730b';
const files = [
  "index.html",
  "manifest.webmanifest",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "dist/miniForestCamp.bundle.js",
  "css/fonts.css",
  "css/style.css",
  "assets/fonts/manrope-cyrillic-400-normal.woff2",
  "assets/fonts/manrope-latin-400-normal.woff2",
  "assets/fonts/manrope-cyrillic-500-normal.woff2",
  "assets/fonts/manrope-latin-500-normal.woff2",
  "assets/fonts/manrope-cyrillic-600-normal.woff2",
  "assets/fonts/manrope-latin-600-normal.woff2",
  "assets/fonts/manrope-cyrillic-700-normal.woff2",
  "assets/fonts/manrope-latin-700-normal.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-400-normal.woff2",
  "assets/fonts/jetbrains-mono-latin-400-normal.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-500-normal.woff2",
  "assets/fonts/jetbrains-mono-latin-500-normal.woff2",
  "assets/fonts/jetbrains-mono-cyrillic-600-normal.woff2",
  "assets/fonts/jetbrains-mono-latin-600-normal.woff2"
];
// Список ресурсов и версия кэша добавляются при сборке.
const prefix = 'miniForestCamp:' + self.registration.scope + ':';
const cacheName = prefix + version;
const index = new URL('index.html', self.registration.scope).href;
const urls = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  // Не заменяем предыдущую версию, пока не загружен весь комплект.
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(Array.from(urls, url => new Request(url, { cache: 'reload' })))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url = request.url;
  if (request.mode === 'navigate') {
    const path = url.split('?')[0];
    if (path === self.registration.scope || path === index) url = index;
  }
  if (!urls.has(url)) return;
  event.respondWith(caches.match(url, { cacheName }).then(response => response || fetch(request)));
});
