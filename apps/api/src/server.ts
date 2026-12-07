import { buildApp } from './app'
import { loadConfig } from './config'
import { createContainer } from './container'

const config = loadConfig()
const container = createContainer(config)
const app = await buildApp(container)

container.notificationManager.start()

const shutdown = async () => {
  container.notificationManager.stop()
  await app.close()
  await container.pool.end()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

await app.listen({ port: config.PORT ?? config.API_PORT, host: config.HOST })
