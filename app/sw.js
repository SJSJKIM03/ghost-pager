/* Ghost Pager 8282 service worker (design: Service Worker; requirements 7.2, 7.3).
 * The build (vite.config.ts, plugin "ghost-pager-sw") replaces the two placeholders below
 * with the precache URL list and a version derived from the hashed asset names.
 * - Precaches the app shell: index.html, hashed JS/CSS, fonts, icons, manifest.
 * - Navigations: network first, cached shell when offline (so a reload works offline).
 * - Static assets: cache first.
 * - Never intercepts /api/*, /ws or /healthz: pages are never served from a cache.
 */
const PRECACHE = self.__PRECACHE__
const CACHE = 'ghost-pager-' + self.__VERSION__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ghost-pager-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws' || url.pathname === '/healthz') return

  if (req.mode === 'navigate') {
    // Offline: every navigation (/, /?slot=2, deep links) gets the cached app shell.
    // The shell is precached as "/" — Vite emits index.html after the precache list is built,
    // so "/index.html" is not in it (an E2E test caught the old lookup failing offline).
    event.respondWith(
      fetch(req).catch(() => caches.match('/', { cacheName: CACHE }).then((hit) => hit || Response.error())),
    )
    return
  }
  event.respondWith(caches.match(req, { cacheName: CACHE }).then((hit) => hit || fetch(req)))
})
