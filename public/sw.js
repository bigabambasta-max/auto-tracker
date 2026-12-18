const CACHE = 'auto-care-12'
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const page = await fetch('/', { cache: 'reload' })
      if (!page.ok || page.redirected) throw Error('Page unavailable')
      const html = await page.clone().text()
      const assets = [
        ...new Set(
          Array.from(html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g), (m) => m[1]),
        ),
      ]
      await cache.addAll(['/dial.svg', '/icon-192.png', '/cars.json', '/catalog.txt', ...assets])
      await cache.put('/', page)
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if ((k.startsWith('auto-tracker-offline-') || k.startsWith('auto-care-')) && k !== CACHE)
          await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (event) => {
  const req = event.request,
    u = new URL(req.url)
  if (req.method !== 'GET' || u.origin !== location.origin) return
  const page = req.mode === 'navigate' && u.pathname === '/'
  if (
    !page &&
    !u.pathname.startsWith('/_next/static/') &&
    !u.pathname.startsWith('/reader/') &&
    !['/dial.svg', '/icon-192.png', '/cars.json', '/catalog.txt'].includes(u.pathname)
  )
    return
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      try {
        const res = await fetch(req)
        if (!res.ok || res.redirected) return res
        await cache.put(page ? '/' : req, res.clone())
        return res
      } catch {
        return (await cache.match(page ? '/' : req)) || Response.error()
      }
    })(),
  )
})
const route = (value) => (['home'].includes(value) ? value : 'home')
async function localBody(tag) {
  const match = /^([0-9a-f-]{36})-(soon|due)$/.exec(tag)
  if (!match) return
  const labels = await Promise.race([
    new Promise((resolve, reject) => {
      const req = indexedDB.open('keyval-store')
      req.onupgradeneeded = () => req.transaction.abort()
      req.onerror = reject
      req.onsuccess = () => {
        const db = req.result
        try {
          const read = db.transaction('keyval').objectStore('keyval').get('care-alerts-v1')
          read.onsuccess = () => resolve(read.result)
          read.onerror = reject
        } catch (e) {
          reject(e)
        } finally {
          db.close()
        }
      }
    }),
    new Promise((resolve) => setTimeout(resolve, 1500)),
  ])
  const label = labels?.[match[1]]
  if (typeof label !== 'string' || !label) return
  const parts = label.match(/^(\p{Extended_Pictographic}\uFE0F?) (.+)$/u)
  const icon = parts?.[1] || '🚗'
  return icon + (match[2] === 'soon' ? ' Скоро срок. ' : ' ') + (parts?.[2] || label)
}
self.addEventListener('push', (event) => {
  let msg
  try {
    msg = event.data.json()
  } catch {
    msg = {}
  }
  event.waitUntil(
    localBody(msg?.tag)
      .catch(() => undefined)
      .then((body) =>
        self.registration.showNotification('AutoMate', {
          body:
            body || (msg?.tag === 'test' ? '✅ ' : '🔔 ') + (msg?.body || 'Проверьте напоминания'),
          icon: '/icon-192.png',
          tag: msg?.tag,
          data: { page: route(msg?.page) },
        }),
      ),
  )
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = new URL('/#' + route(event.notification.data?.page), self.location.origin)
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clients) {
        if (new URL(client.url).origin === path.origin) {
          client.postMessage('home')
          return client.focus()
        }
      }
      return self.clients.openWindow(path.href)
    })(),
  )
})
