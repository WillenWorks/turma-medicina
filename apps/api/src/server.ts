import { buildApp } from './app'
import { loadConfig } from './config'
import { createContainer } from './container'
import { eachCohort, enableTenantIsolation } from './db/tenant'

const config = loadConfig()
const container = createContainer(config)
const app = await buildApp(container)
// Isolamento por turma (spec 0022): sem o papel com RLS em produção, a API não sobe (o deploy volta a versão anterior).
const rlsRole = await enableTenantIsolation(container.pool, config, app.log)
if (rlsRole) app.log.info(`Isolamento por turma ligado (papel ${rlsRole}).`)

// Rotinas em segundo plano: uma rodada por turma em uso, no contexto dela.
const perCohort = eachCohort(container.cohorts, app.log, config)
container.notificationManager.start(perCohort)
container.digestManager.start(perCohort)
container.wallManager.start(perCohort)
// Arquivos de materiais apagados saem do Storage depois do prazo de desfazer (spec 0011).
const PURGE_INTERVAL_MS = 10 * 60_000
const purgeTimer = setInterval(() => {
  void perCohort(() => container.materialManager.purgeDeletedFiles())
}, PURGE_INTERVAL_MS)

const shutdown = async () => {
  container.notificationManager.stop()
  container.digestManager.stop()
  container.wallManager.stop()
  clearInterval(purgeTimer)
  await app.close()
  await container.pool.end()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

await app.listen({ port: config.PORT ?? config.API_PORT, host: config.HOST })
