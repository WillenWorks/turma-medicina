import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { inviteUrl } from '../lib/invite-rules'
import { parse } from '../lib/validate'
import { requireAdmin } from '../plugins/auth'

const idQuery = z.object({ id: z.uuid('id is required') })
const createBody = z.object({
  label: z.string().max(80).optional(),
  days: z.number().int().min(1).max(60).optional(),
  maxUses: z.number().int().min(1).max(1000).optional(),
})
const tokenQuery = z.object({ token: z.string().min(10).max(100) })
const CHECK_RATE_LIMIT = { max: 20, timeWindow: '1 minute' }

/** Convite por link (spec 0025). Criar e cancelar: admin da turma (quem aprova os pedidos de acesso). */
export function inviteRoutes(app: FastifyInstance, c: Container) {
  app.post('/invites/list', async (request) => {
    requireAdmin(request)
    return { items: await c.inviteManager.list() }
  })

  app.post('/invites/create', async (request) => {
    const user = requireAdmin(request)
    const { id, token } = await c.inviteManager.create(user, parse(createBody, request.body ?? {}))
    // O token só aparece agora; no banco fica só o hash.
    return { id, url: inviteUrl(request.hostname, token) }
  })

  app.post('/invites/revoke', async (request) => {
    requireAdmin(request)
    const { id } = parse(idQuery, request.query)
    return c.inviteManager.revoke(id)
  })

  app.get('/invites/check', { config: { rateLimit: CHECK_RATE_LIMIT } }, async (request) => {
    const { token } = parse(tokenQuery, request.query)
    return c.inviteManager.check(token)
  })
}
