import type { FastifyInstance, FastifyReply } from 'fastify'
import { z } from 'zod'
import { calendarFeedQuery, commentTarget, createCommentRequest, updateCommentRequest } from '@turma/shared/schemas'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const COMMENT_RATE_LIMIT = { max: 20, timeWindow: '1 minute' }
const FEED_RATE_LIMIT = { max: 30, timeWindow: '1 minute' }

function sendIcs(reply: FastifyReply, ics: string, download: boolean) {
  return reply
    .header('Content-Type', 'text/calendar; charset=utf-8')
    .header('Cache-Control', 'private, max-age=300')
    .header('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="agenda-medicina.ics"`)
    .send(ics)
}

export function socialRoutes(app: FastifyInstance, c: Container) {
  // Comentários -----------------------------------------------------------------
  app.get('/comments', async (request) => {
    const user = requireActive(request)
    return c.commentManager.list(user, parse(commentTarget, request.query))
  })

  app.post('/comments/create', { config: { rateLimit: COMMENT_RATE_LIMIT } }, async (request) => {
    const user = requireActive(request)
    const body = parse(createCommentRequest, request.body)
    return c.commentManager.create(user, body, body.body)
  })

  app.post('/comments/update', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.commentManager.update(user, id, parse(updateCommentRequest, request.body).body)
  })

  app.post('/comments/delete', async (request) => {
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.commentManager.delete(user, id)
  })

  // Agenda em .ics ----------------------------------------------------------------
  // Texto puro: escapa do hook que converte JSON para snake_case.
  app.get('/calendar/download', async (request, reply) => {
    const user = requireActive(request)
    const { verde } = parse(calendarFeedQuery, request.query)
    return sendIcs(reply, await c.calendarManager.icsFor(user, verde === '1'), true)
  })

  app.post('/calendar/link', async (request) => {
    const user = requireActive(request)
    return c.calendarManager.createLink(user)
  })

  /** Público por design: o Google Agenda busca este endereço sem cookie. O token secreto é a autorização. */
  app.get('/calendar/feed', { config: { rateLimit: FEED_RATE_LIMIT } }, async (request, reply) => {
    const { token, verde } = parse(calendarFeedQuery, request.query)
    if (!token) {
      return reply.status(404).send('')
    }
    return sendIcs(reply, await c.calendarManager.icsForToken(token, verde === '1'), false)
  })
}
