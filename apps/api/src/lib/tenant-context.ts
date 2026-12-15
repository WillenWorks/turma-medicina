import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Turma da operação em curso (spec 0022, fase 2b). Cada requisição roda dentro do contexto da turma do endereço; as
 * rotinas em segundo plano rodam turma a turma. O pool do banco copia o valor para `app.cohort_id` a cada conexão
 * emprestada: as políticas RLS filtram por ele e o DEFAULT de cohort_id grava com ele.
 */
interface TenantStore {
  cohortId: string
}

const storage = new AsyncLocalStorage<TenantStore>()

export function runWithCohort<T>(cohortId: string, fn: () => T): T {
  return storage.run({ cohortId }, fn)
}

export function currentCohortId(): string | null {
  return storage.getStore()?.cohortId ?? null
}
