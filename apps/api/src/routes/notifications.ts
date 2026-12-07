import type { FastifyInstance } from 'fastify'
import { createAnnouncementRequest, listNotificationsRequest, markNotificationsReadRequest, preferencesRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requirePublisher } from '../plugins/auth'

const SSE_HEARTBEAT_MS = 25_000

export function notificationRoutes(app: FastifyInstance, c: Container) {
  app.post('/notifications/list', async (request) => {
    const user = requireActive(request)
    const { offset, limit } = parse(listNotificationsRequest, request.body)
    return c.notificationManager.list(user, offset, limit)
  })

  app.get('/notifications/unread-count', async (request) => {
    const user = requireActive(request)
    return c.notificationManager.unreadCount(user)
  })

  app.post('/notifications/read', async (request) => {
    const user = requireActive(request)
    const { ids } = parse(markNotificationsReadRequest, request.body)
    return c.notificationManager.markRead(user, ids ?? null)
  })

  app.post('/announcements/create', async (request) => {
    const user = requirePublisher(request)
    return c.notificationManager.announce(user, parse(createAnnouncementRequest, request.body))
  })

  app.post('/me/preferences', async (request) => {
    const user = requireActive(request)
    return c.notificationManager.setEmailPreference(user, parse(preferencesRequest, request.body).notifyEmail)
  })

  /** Server-Sent Events por pessoa: "chegou aviso novo" → o site mostra o toast. */
  app.get('/notifications/stream', async (request, reply) => {
    const user = requireActive(request)
    reply.hijack()
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': c.config.WEB_ORIGIN,
      'Access-Control-Allow-Credentials': 'true',
    })
    reply.raw.write('retry: 5000\n\n')
    const unsubscribe = c.notificationManager.subscribe(user.id, () => reply.raw.write('event: changed\ndata: {}\n\n'))
    const heartbeat = setInterval(() => reply.raw.write(': ping\n\n'), SSE_HEARTBEAT_MS)
    request.raw.on('close', () => {
      clearInterval(heartbeat)
      unsubscribe()
    })
  })
}
