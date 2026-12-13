// Site antigo (Vercel) desligado na virada para a VPS (13/12/2026): tudo redireciona para https://t1.memorymed.cloud.
// Este service worker substitui o antigo nos aparelhos que instalaram o app: apaga o cache, se desregistra e
// recarrega as abas, que então caem no redirecionamento. Sem ele, o app instalado continuaria abrindo a cópia velha.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) await caches.delete(key)
      await self.registration.unregister()
      const clients = await self.clients.matchAll({ type: 'window' })
      for (const client of clients) client.navigate(client.url)
    })(),
  )
})
