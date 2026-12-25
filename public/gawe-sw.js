// Gawe offline worker. Hand-written so it does not depend on a build plugin.
// Strategy: navigations are network-first with cache fallback (so a visited page works offline);
// same-origin static assets (/_next/, icons, fonts, JSON) are cache-first and refreshed in the background.
// Cross-origin requests (analytics, OCR language data CDN) are never touched.
const CACHE = 'gawe-offline-v1'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  const isNavigation = req.mode === 'navigate'
  const isStatic = url.pathname.startsWith('/_next/') || /\.(png|jpe?g|svg|webp|ico|woff2?|json|css|js|wasm)$/.test(url.pathname)
  if (!isNavigation && !isStatic) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const cached = await cache.match(req)
    const network = fetch(req).then((res) => {
      if (res.ok && res.type === 'basic') cache.put(req, res.clone())
      return res
    }).catch(() => null)

    if (isNavigation) {
      return (await network) || cached || new Response('Offline: this page has not been opened on this device yet.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })
    }
    return cached || (await network) || new Response('', { status: 504 })
  })())
})
