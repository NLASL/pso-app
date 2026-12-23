// Guarda l'app al mòbil perquè s'obri sense cobertura. Primer la xarxa, i si no n'hi ha, la còpia.
const V = 'pso-2';
const FITXERS = ['./', 'index.html', 'styles.css', 'config.js', 'core.js', 'store.js', 'app.js', 'manifest.webmanifest', 'icona-192.png', 'logo-pso.png', 'logo-pso-icona.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FITXERS)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(V).then((k) => k.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
