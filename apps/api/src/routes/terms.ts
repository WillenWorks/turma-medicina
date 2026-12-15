import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { parse } from '../lib/validate'
import { requireAdmin } from '../plugins/auth'

const advanceBody = z.object({
  currentTermId: z.uuid('currentTermId is required'),
  label: z.string().max(80),
  startsOn: z.string().max(10),
  copyDisciplines: z.boolean().default(false),
})

/** Passagem de período (spec 0028). Só o admin da turma. */
export function termRoutes(app: FastifyInstance, c: Container) {
  app.get('/terms/overview', async (request) => {
    requireAdmin(request)
    return c.termManager.overview()
  })

  app.post('/terms/advance', async (request) => {
    requireAdmin(request)
    return c.termManager.advance(parse(advanceBody, request.body))
  })
}
