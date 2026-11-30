const prefix = 'study-master:' + self.registration.scope + ':'
const cacheName = prefix + version
const url = file => new URL(file, self.registration.scope).href
const assets = new Set(files.map(url))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll([...assets])))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const cacheKey = event.request.mode === 'navigate' &&
    [url('./'),url('index.html')].includes(new URL(event.request.url).origin + new URL(event.request.url).pathname)
    ? url('index.html') : event.request.url
  if (!assets.has(cacheKey)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    await cache.match(cacheKey) ?? fetch(event.request)))
})
