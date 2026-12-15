import { AsyncLocalStorage } from 'node:async_hooks'
import type { CohortPolicy } from './cohort-policy'

/**
 * Turma da operação em curso (spec 0022, fase 2b). Cada requisição roda dentro do contexto da turma do endereço; as
 * rotinas em segundo plano rodam turma a turma. O pool do banco copia o valor para `app.cohort_id` a cada conexão
 * emprestada: as políticas RLS filtram por ele e o DEFAULT de cohort_id grava com ele.
 */
interface TenantStore {
  cohortId: string
  /** Configuração da turma (domínio do e-mail, papéis, nome) — ausente em testes e scripts. */
  policy?: CohortPolicy
  /** Convite válido nesta requisição (spec 0025): libera e-mail de qualquer domínio. */
  invited?: boolean
}

const storage = new AsyncLocalStorage<TenantStore>()

export function runWithCohort<T>(cohortId: string, fn: () => T, policy?: CohortPolicy): T {
  return storage.run({ cohortId, policy }, fn)
}

export function currentPolicy(): CohortPolicy | null {
  return storage.getStore()?.policy ?? null
}

export function currentCohortId(): string | null {
  return storage.getStore()?.cohortId ?? null
}

/** Marca a requisição como vinda de um convite válido da turma (spec 0025). */
export function markInvited(): void {
  const store = storage.getStore()
  if (store) store.invited = true
}

export function isInvited(): boolean {
  return storage.getStore()?.invited === true
}
