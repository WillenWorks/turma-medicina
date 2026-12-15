import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'
import type { Container } from './container'
import { keysToCamel, keysToSnake } from '@turma/shared'
import { AppError } from './lib/errors'
import { registerAuth } from './plugins/auth'
import { registerCohort } from './plugins/cohort'
import { academicRoutes } from './routes/academic'
import { authRoutes } from './routes/auth'
import { contentRoutes } from './routes/content'
import { devStorageRoutes } from './routes/dev-storage'
import { LocalDiskStorage } from './services/file-storage'
import { scheduleRoutes } from './routes/schedule'
import { professorRoutes } from './routes/professors'
import { platformRoutes } from './routes/platform'
import { rosterRoutes } from './routes/roster'
import { termRoutes } from './routes/terms'
import { auditRoutes } from './routes/audit'
import { accountRoutes } from './routes/account'
import { registerAudit } from './plugins/audit'
import { inviteRoutes } from './routes/invites'
import { brandingRoutes } from './routes/branding'
import { socialRoutes } from './routes/social'
import { notificationRoutes } from './routes/notifications'
import { wallRoutes } from './routes/wall'

const GLOBAL_RATE_LIMIT = { max: 300, timeWindow: '1 minute' }

export async function buildApp(c: Container) {
  const app = Fastify({
    logger: { level: c.config.NODE_ENV === 'production' ? 'info' : 'debug', transport: undefined },
    trustProxy: true,
  })

  await app.register(helmet)
  await app.register(cors, { origin: c.config.WEB_ORIGIN, credentials: true, methods: ['GET', 'HEAD', 'POST', 'PUT'] })
  await app.register(cookie, { secret: c.config.SESSION_SECRET })
  await app.register(rateLimit, GLOBAL_RATE_LIMIT)

  // Borda snake_case ↔ camelCase: o resto do código só conhece camelCase.
  app.addHook('preValidation', async (request) => {
    if (request.body && typeof request.body === 'object' && !Buffer.isBuffer(request.body)) {
      request.body = keysToCamel(request.body)
    }
    if (request.query && typeof request.query === 'object') {
      request.query = keysToCamel(request.query)
    }
  })
  app.addHook('preSerialization', async (_request, _reply, payload) => (typeof payload === 'string' ? payload : keysToSnake(payload)))

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      // Falhas de infraestrutura (ex.: envio de e-mail) ficam no log com a causa real; o usuário vê só a mensagem amigável.
      if (error.status >= 500) {
        request.log.error({ err: error, cause: error.cause }, error.message)
      }
      return reply.status(error.status).send({
        error: { code: error.code, message: error.message, status: error.status, details: error.details ?? [] },
      })
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status >= 500) {
      request.log.error(error)
    }
    return reply.status(status).send({
      error: { code: status === 429 ? 'RATE_LIMITED' : 'INTERNAL', message: status === 429 ? 'Muitas tentativas. Aguarde um minuto.' : 'Erro inesperado. Tente novamente.', status },
    })
  })

  registerCohort(app, c)
  registerAuth(app, c)
  registerAudit(app, c)
  // Toca o banco: o monitor externo que chama /health mantém a API acordada e o Supabase sem pausar.
  app.get('/health', async () => {
    await c.pool.query('select 1')
    return { ok: true }
  })
  authRoutes(app, c)
  academicRoutes(app, c)
  scheduleRoutes(app, c)
  professorRoutes(app, c)
  platformRoutes(app, c)
  rosterRoutes(app, c)
  termRoutes(app, c)
  auditRoutes(app, c)
  accountRoutes(app, c)
  inviteRoutes(app, c)
  brandingRoutes(app, c)
  contentRoutes(app, c)
  if (c.fileStorage instanceof LocalDiskStorage) {
    await app.register(devStorageRoutes(c.fileStorage))
  }
  socialRoutes(app, c)
  notificationRoutes(app, c)
  wallRoutes(app, c)

  return app
}
