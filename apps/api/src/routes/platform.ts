import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Container } from '../container'
import { AppError } from '../lib/errors'
import { cohortSlugFromHost } from '../lib/tenant-rules'
import { parse } from '../lib/validate'
import { requireActive, setSessionCookie } from '../plugins/auth'

const START_RATE_LIMIT = { max: 5, timeWindow: '1 minute' }
const VERIFY_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }

const startRequest = z.object({
  name: z.string().max(120),
  email: z.string().max(200),
  institution: z.string().max(160),
  course: z.string().max(80).default('medicina'),
  cohortName: z.string().max(120),
  slug: z.string().max(60),
  termLabel: z.string().max(10),
  termStartsOn: z.string().max(10),
  groups: z.array(z.string().max(10)).max(20),
})
const verifyRequest = z.object({ id: z.uuid(), code: z.string().min(4).max(10) })
const slugQuery = z.object({ slug: z.string().max(60) })
const idQuery = z.object({ id: z.uuid('id is required') })
const rejectRequest = z.object({ reason: z.string().max(500).default('') })
const generalLogin = z.object({ login: z.string().min(1).max(60), password: z.string().min(1).max(512) })
const generalSetup = z.object({ token: z.string().min(1).max(200), password: z.string().min(1).max(512) })
const GENERAL_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }

/**
 * Cadastro self-service de turma (spec 0023). Só no endereço da plataforma (nunca no endereço de uma turma) e só
 * com COHORT_SIGNUP_ENABLED — o mesmo código roda em ambientes sem o cadastro.
 */
export function platformRoutes(app: FastifyInstance, c: Container) {
  const guard = (request: FastifyRequest) => {
    if (!c.config.COHORT_SIGNUP_ENABLED || cohortSlugFromHost(request.hostname, c.config.TENANT_BASE_DOMAIN) !== null) {
      throw new AppError('NOT_FOUND', 'Rota indisponível.')
    }
  }

  // Acesso geral (AdminMed): só no endereço da plataforma, onde mora a conta.
  const generalGuard = (request: FastifyRequest) => {
    if (!c.generalAccessManager.enabled || cohortSlugFromHost(request.hostname, c.config.TENANT_BASE_DOMAIN) !== null) {
      throw new AppError('NOT_FOUND', 'Rota indisponível.')
    }
  }

  app.get('/platform/access/status', async (request) => {
    if (!c.generalAccessManager.enabled || cohortSlugFromHost(request.hostname, c.config.TENANT_BASE_DOMAIN) !== null) {
      return { enabled: false, configured: false, login: null }
    }
    return c.generalAccessManager.status()
  })

  app.post('/platform/access/setup', { config: { rateLimit: GENERAL_RATE_LIMIT } }, async (request, reply) => {
    generalGuard(request)
    const { token, password } = parse(generalSetup, request.body)
    const result = await c.generalAccessManager.setup(token, password, request.headers['user-agent'])
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.post('/platform/access/login', { config: { rateLimit: GENERAL_RATE_LIMIT } }, async (request, reply) => {
    generalGuard(request)
    const { login, password } = parse(generalLogin, request.body)
    const result = await c.generalAccessManager.login(login, password, request.headers['user-agent'])
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.get('/platform/signup/options', async (request) => {
    const enabled = c.config.COHORT_SIGNUP_ENABLED && cohortSlugFromHost(request.hostname, c.config.TENANT_BASE_DOMAIN) === null
    return { enabled, baseDomain: c.config.TENANT_BASE_DOMAIN }
  })

  app.get('/platform/signup/slug', async (request) => {
    guard(request)
    const { slug } = parse(slugQuery, request.query)
    return c.cohortRequestManager.checkSlug(slug.trim().toLowerCase())
  })

  app.post('/platform/signup/start', { config: { rateLimit: START_RATE_LIMIT } }, async (request) => {
    guard(request)
    const b = parse(startRequest, request.body)
    return c.cohortRequestManager.start(b)
  })

  app.post('/platform/signup/verify', { config: { rateLimit: VERIFY_RATE_LIMIT } }, async (request) => {
    guard(request)
    const { id, code } = parse(verifyRequest, request.body)
    return c.cohortRequestManager.verify(id, code)
  })

  app.get('/platform/requests/me', async (request) => {
    guard(request)
    const user = requireActive(request)
    return { platformAdmin: c.cohortRequestManager.isPlatformAdmin(user.email) }
  })

  /** Painel da plataforma (spec 0030): só o responsável pela plataforma. */
  app.get('/platform/dashboard', async (request) => {
    guard(request)
    const user = requireActive(request)
    if (!c.cohortRequestManager.isPlatformAdmin(user.email)) throw new AppError('FORBIDDEN', 'Só o responsável pela plataforma.')
    return c.platformStatsManager.dashboard()
  })

  app.post('/platform/requests/list', async (request) => {
    guard(request)
    const user = requireActive(request)
    return { items: await c.cohortRequestManager.list(user.email) }
  })

  app.post('/platform/requests/approve', async (request) => {
    guard(request)
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    return c.cohortRequestManager.approve(user.email, id)
  })

  app.post('/platform/requests/reject', async (request) => {
    guard(request)
    const user = requireActive(request)
    const { id } = parse(idQuery, request.query)
    const { reason } = parse(rejectRequest, request.body ?? {})
    return c.cohortRequestManager.reject(user.email, id, reason)
  })
}
