/* Service worker do site da turma (spec 0012). Escrito à mão, sem plugin.
 * - /assets/* (nome com hash do build): cache primeiro.
 * - Páginas (navegação): rede primeiro; sem rede, a última versão guardada.
 * - Ícones/manifesto: devolve o guardado e atualiza em segundo plano.
 * - NUNCA guarda /api/* (dados pessoais e sessão) nem outros domínios.
 * O build carimba VERSION (vite.config.ts): arquivo novo a cada deploy = o navegador percebe a versão nova.
 */
const VERSION = '__BUILD_ID__'
const CACHE = 'turma-' + VERSION
const SHELL_KEY = '/'

function cachePolicy(req, origin) {
  if (req.method !== 'GET') return 'none'
  const url = new URL(req.url)
  if (url.origin !== origin) return 'none'
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return 'none'
  if (url.pathname === '/sw.js') return 'none'
  if (url.pathname.startsWith('/assets/')) return 'asset'
  if (req.mode === 'navigate') return 'page'
  if (/\.(png|svg|ico|webmanifest)$/.test(url.pathname)) return 'static'
  return 'none'
}

self.addEventListener('install', (event) => {
  // Guarda a página e os arquivos que ela carrega: assim o site abre sem rede já na próxima visita.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const res = await fetch(SHELL_KEY, { cache: 'no-cache' })
      if (!res.ok) return
      const html = await res.clone().text()
      await cache.put(SHELL_KEY, res)
      const assets = [...new Set(html.match(/\/assets\/[^"'\s)]+/g) || [])]
      await cache.addAll([...assets, '/manifest.webmanifest', '/icon-192.png'])
    })(),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((n) => n.startsWith('turma-') && n !== CACHE).map((n) => caches.delete(n)))
      await self.clients.claim()
    })(),
  )
})

// O site pede para trocar de versão quando a pessoa toca em "Atualizar".
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const policy = cachePolicy(event.request, self.location.origin)
  if (policy === 'none') return
  if (policy === 'asset') event.respondWith(cacheFirst(event.request))
  else if (policy === 'page') event.respondWith(networkFirstPage(event.request))
  else event.respondWith(staleWhileRevalidate(event))
})

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (res.ok) await cache.put(request, res.clone())
  return res
}

async function networkFirstPage(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await fetch(request)
    // Toda rota do site devolve o mesmo index.html (SPA): guarda uma cópia só.
    if (res.ok && res.type === 'basic') await cache.put(SHELL_KEY, res.clone())
    return res
  } catch (err) {
    const hit = await cache.match(SHELL_KEY)
    if (hit) return hit
    throw err
  }
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(event.request)
  const update = fetch(event.request).then(async (res) => {
    if (res.ok) await cache.put(event.request, res.clone())
    return res
  })
  if (hit) {
    event.waitUntil(update.catch(() => undefined))
    return hit
  }
  return update
}

// ---- Push (spec 0013) ----------------------------------------------------------------
// A API manda { title, body, link, tag, unread } (apps/api/src/services/push-sender.ts).
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (e) {
    data = { title: event.data ? event.data.text() : 'Medicina 2026–2032' }
  }
  const tasks = [
    self.registration.showNotification(data.title || 'Medicina 2026–2032', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag,
      lang: 'pt-BR',
      data: { link: data.link || '/avisos' },
    }),
  ]
  if (typeof data.unread === 'number' && self.navigator.setAppBadge) {
    tasks.push(data.unread > 0 ? self.navigator.setAppBadge(data.unread) : self.navigator.clearAppBadge())
  }
  event.waitUntil(Promise.all(tasks).catch(() => undefined))
})

// Tocar na notificação: usa a aba/app já aberto (se houver) e vai para o link do aviso.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/avisos'
  const target = new URL(link, self.location.origin).href
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        return open.navigate(target).catch(() => open.postMessage({ type: 'navigate', link }))
      }
      return self.clients.openWindow(target)
    })(),
  )
})
