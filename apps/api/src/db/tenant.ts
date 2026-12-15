import { resolveCohortPolicy, type PolicyEnv } from '../lib/cohort-policy'
import { rlsDecision } from '../lib/tenant-rules'
import { runWithCohort } from '../lib/tenant-context'
import type { DefaultCohortRepository } from '../repositories/cohort-repository'
import type { TenantPool } from './client'

/**
 * Liga o isolamento por turma no pool (spec 0022): confere que o papel com RLS existe e que a conta do banco pode
 * assumi-lo. Falha (e a API não sobe) se o papel faltar — o deploy então volta para a versão anterior.
 */
export async function enableTenantIsolation(
  pool: TenantPool,
  config: { NODE_ENV: string; DB_RLS_ROLE: string },
  log: { warn: (msg: string) => void },
): Promise<string | null> {
  const decision = rlsDecision(config)
  if (decision.role === null) {
    if (decision.problem) {
      throw new Error(`Isolamento por turma: ${decision.problem}`)
    }
    log.warn('Isolamento por turma no banco DESLIGADO (sem DB_RLS_ROLE): a API vê todas as turmas.')
    return null
  }
  const { rows } = (await pool.query(
    "SELECT (SELECT pg_has_role(current_user, oid, 'SET') FROM pg_roles WHERE rolname = $1) AS ok",
    [decision.role],
  )) as { rows: { ok: boolean | null }[] }
  if (!rows[0]?.ok) {
    throw new Error(`Isolamento por turma: o papel "${decision.role}" não existe ou esta conta não pode assumi-lo.`)
  }
  pool.tenant = { ...pool.tenant, rlsRole: decision.role }
  return decision.role
}

/** Roda uma rotina em segundo plano uma vez para cada turma em uso, cada uma no seu contexto. */
export function eachCohort(
  cohorts: Pick<DefaultCohortRepository, 'listLive'>,
  log: { error: (obj: unknown, msg: string) => void },
  env?: PolicyEnv,
) {
  return async (job: () => Promise<unknown>): Promise<void> => {
    let list
    try {
      list = await cohorts.listLive()
    } catch (err) {
      log.error({ err }, 'rotina: falha ao listar as turmas')
      return
    }
    for (const cohort of list) {
      try {
        await runWithCohort(cohort.id, job, env ? resolveCohortPolicy(cohort, env) : undefined)
      } catch (err) {
        log.error({ err, cohort: cohort.slug }, 'rotina falhou nesta turma')
      }
    }
  }
}
