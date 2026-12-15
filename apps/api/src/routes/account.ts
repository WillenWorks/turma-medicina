import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireActive, requireUser, SESSION_COOKIE } from '../plugins/auth'

const deleteBody = z.object({ confirmation: z.string().max(40) })

/** Direitos do titular (spec 0029). */
export function accountRoutes(app: FastifyInstance, c: Container) {
  /** Arquivo JSON para baixar. Texto pronto: as chaves já saem em snake_case e em português. */
  app.get('/account/export', async (request, reply) => {
    const user = requireActive(request)
    const data = await c.accountManager.export(user)
    const day = new Date().toISOString().slice(0, 10)
    return reply
      .header('Content-Type', 'application/json; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="meus-dados-${day}.json"`)
      .header('Cache-Control', 'no-store')
      .send(JSON.stringify(data, null, 2))
  })

  app.post('/account/delete', async (request, reply) => {
    const user = requireUser(request)
    const { confirmation } = parse(deleteBody, request.body)
    const result = await c.accountManager.delete(user, confirmation, request.cohort)
    reply.clearCookie(SESSION_COOKIE, { path: '/' })
    return result
  })
}
