// Свіжа версія з мережі, а без інтернету остання збережена
const CACHE = "iskra-1"
const FILES = ["./", "manifest.webmanifest", "icon-180.png", "icon-192.png", "icon-512.png"]
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith("iskra-") && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())))
self.addEventListener("fetch", (e) => {
  const { request } = e
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return
  e.respondWith(fetch(request).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(request, copy))) }
    return res
  }).catch(async () => (await caches.match(request, { ignoreSearch: true })) || (request.mode === "navigate" && (await caches.match("./"))) || Response.error()))
})
