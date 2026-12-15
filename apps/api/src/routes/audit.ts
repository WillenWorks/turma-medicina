import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { AUDITED_ACTIONS } from '../lib/audit-rules'
import { parse } from '../lib/validate'
import { requireAdmin } from '../plugins/auth'

const listBody = z.object({ offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(100).default(50) })

/** Registro das ações de administração (spec 0029): só o admin da turma lê. */
export function auditRoutes(app: FastifyInstance, c: Container) {
  app.post('/admin/audit/list', async (request) => {
    requireAdmin(request)
    const { offset, limit } = parse(listBody, request.body ?? {})
    const rows = await c.auditRepo.list(offset, limit)
    return {
      items: rows.map((r) => ({
        id: r.id,
        action: r.action,
        label: AUDITED_ACTIONS[r.action] ?? r.action,
        targetId: r.targetId,
        ok: r.status < 400,
        status: r.status,
        createdAt: r.createdAt,
        actorName: r.actorName ?? 'Conta excluída',
        actorRole: r.actorRole,
      })),
    }
  })
}
