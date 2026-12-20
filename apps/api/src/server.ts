import { buildApp } from './app'
import { loadConfig } from './config'
import { createContainer } from './container'

const config = loadConfig()
const container = createContainer(config)
const app = await buildApp(container)

container.notificationManager.start()
container.digestManager.start()
container.wallManager.start()
container.seasonalManager.start()
// Arquivos de materiais apagados saem do Storage depois do prazo de desfazer (spec 0011).
const PURGE_INTERVAL_MS = 10 * 60_000
const purgeTimer = setInterval(() => {
  container.materialManager.purgeDeletedFiles().catch((err: unknown) => app.log.error({ err }, 'limpeza de arquivos apagados falhou'))
}, PURGE_INTERVAL_MS)

const shutdown = async () => {
  container.notificationManager.stop()
  container.digestManager.stop()
  container.wallManager.stop()
  container.seasonalManager.stop()
  clearInterval(purgeTimer)
  await app.close()
  await container.pool.end()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

await app.listen({ port: config.PORT ?? config.API_PORT, host: config.HOST })
