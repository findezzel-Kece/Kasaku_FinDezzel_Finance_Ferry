// Cache dasar supaya aplikasi bisa dibuka offline (perlu localhost/HTTPS)
// Strategi: ambil dari jaringan dulu (agar update langsung terlihat), cadangan dari cache saat offline.
const CACHE = "kasaku-v4";
const FILES = ["index.html", "style.css", "script.js", "manifest.json", "assets/kasku-logo.png", "assets/icon-192.png", "assets/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
