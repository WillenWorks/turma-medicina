import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { AppError } from '../lib/errors'
import { parse } from '../lib/validate'
import { requireAdmin } from '../plugins/auth'
import { buildManifest } from '../lib/manifest-rules'
import { currentPolicy } from '../lib/tenant-context'

const brandingBody = z.object({
  displayName: z.string().max(100).optional(),
  tagline: z.string().max(200).optional(),
  color: z.string().max(10).nullable().optional(),
  logo: z.string().max(300_000).nullable().optional(),
})

/** Marca da turma (spec 0026). */
export function brandingRoutes(app: FastifyInstance, c: Container) {
  app.post('/cohort/branding', { bodyLimit: 400_000 }, async (request) => {
    requireAdmin(request)
    if (!request.cohort) throw new AppError('NOT_FOUND', 'Turma não encontrada.')
    return c.brandingManager.update(request.cohort, parse(brandingBody, request.body))
  })

  /** Logo da turma do endereço. O link leva a versão (?v=), então pode ficar em cache por muito tempo. */
  app.get('/cohort/logo', async (request, reply) => {
    const logo = request.cohort ? c.brandingManager.logoOf(request.cohort) : null
    if (!logo || typeof logo === 'string') throw new AppError('NOT_FOUND', 'Sem logo.')
    return reply
      .header('Content-Type', logo.mime)
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .header('X-Content-Type-Options', 'nosniff')
      .send(logo.bytes)
  })

  /** Manifesto do app instalado (nome e ícone da turma do endereço). String pronta: as chaves já são snake_case. */
  app.get('/cohort/manifest', async (_request, reply) =>
    reply
      .header('Content-Type', 'application/manifest+json; charset=utf-8')
      .header('Cache-Control', 'public, max-age=3600')
      .send(JSON.stringify(buildManifest(currentPolicy()))),
  )
}
