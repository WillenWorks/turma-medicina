import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createAnnouncementRequest, listNotificationsRequest, markNotificationsReadRequest, markReviewRequest, preferencesRequest, pushSubscribeRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requirePublisher } from '../plugins/auth'

const SSE_HEARTBEAT_MS = 25_000
const idQuery = z.object({ id: z.uuid('id is required') })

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
    return c.preferencesManager.update(user, parse(preferencesRequest, request.body))
  })

  // ---- Revisão espaçada (spec 0016) ----
  app.get('/reviews/today', async (request) => {
    const user = requireActive(request)
    return c.reviewManager.today(user)
  })

  app.post('/reviews/mark', async (request) => {
    const user = requireActive(request)
    return c.reviewManager.mark(user, parse(markReviewRequest, request.body))
  })

  // ---- Push (spec 0013) ----
  app.get('/push/config', async (request) => {
    requireActive(request)
    return c.pushManager.config()
  })

  app.post('/push/subscribe', async (request) => {
    const user = requireActive(request)
    return c.pushManager.subscribe(user, parse(pushSubscribeRequest, request.body), request.headers['user-agent'])
  })

  app.get('/push/devices', async (request) => {
    const user = requireActive(request)
    return c.pushManager.devices(user)
  })

  app.post('/push/devices/delete', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.pushManager.remove(user, id)
  })

  app.post('/push/test', async (request) => {
    const user = requireActive(request)
    return c.pushManager.test(user)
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
