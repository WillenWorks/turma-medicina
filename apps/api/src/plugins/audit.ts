import type { FastifyInstance } from 'fastify'
import type { Container } from '../container'
import { auditAction, auditTarget } from '../lib/audit-rules'
import { runWithCohort } from '../lib/tenant-context'

/** Registro das ações de administração (spec 0029): grava depois da resposta; falha aqui não afeta a ação. */
export function registerAudit(app: FastifyInstance, c: Container) {
  app.addHook('onResponse', async (request, reply) => {
    const action = auditAction(request.method, request.url)
    const actor = request.user
    if (!action || !actor || !request.cohort || reply.statusCode >= 500) return
    try {
      await runWithCohort(request.cohort.id, () =>
        c.auditRepo.insert({ actorId: actor.id, action, targetId: auditTarget(request.query), status: reply.statusCode }),
      )
    } catch (err) {
      request.log.error({ err }, 'registro de ações: falha ao gravar')
    }
  })
}
