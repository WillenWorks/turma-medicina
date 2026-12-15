import type { FastifyInstance } from 'fastify'
import type { Container } from '../container'
import { resolveCohortPolicy } from '../lib/cohort-policy'
import { AppError } from '../lib/errors'
import { runWithCohort } from '../lib/tenant-context'
import { pickCohortSlug } from '../lib/tenant-rules'
import { isLiveCohort, type CohortRow } from '../repositories/cohort-repository'

declare module 'fastify' {
  interface FastifyRequest {
    cohort: CohortRow | null
  }
}

/**
 * Turma da requisição pelo endereço (spec 0022): <slug>.memorymed.cloud → turma; dev, localhost e IP → turma padrão.
 * Todo o resto da requisição (inclusive a sessão) roda no contexto dela — registrar ANTES de registerAuth.
 */
export function registerCohort(app: FastifyInstance, c: Container) {
  app.decorateRequest('cohort', null)

  app.addHook('onRequest', (request, _reply, done) => {
    const slug = pickCohortSlug(request.hostname, c.config.TENANT_BASE_DOMAIN, c.config.DEFAULT_COHORT_SLUG)
    c.cohorts.bySlug(slug).then(
      (cohort) => {
        if (!cohort || !isLiveCohort(cohort)) {
          done(new AppError('NOT_FOUND', 'Turma não encontrada neste endereço.'))
          return
        }
        request.cohort = cohort
        runWithCohort(cohort.id, () => done(), resolveCohortPolicy(cohort, c.config))
      },
      (err: unknown) => done(err as Error),
    )
  })
}
