/** Executa uma rodada de rotina em segundo plano. Na API, `eachCohort` (db/tenant.ts) roda uma vez por turma. */
export type JobRunner = (job: () => Promise<unknown>) => Promise<void>

export const runDirect: JobRunner = async (job) => {
  await job()
}
