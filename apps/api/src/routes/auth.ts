import type { FastifyInstance } from 'fastify'
import { resolvePreferences, type MeResponse } from '@turma/shared'
import {
  claimRequest,
  devLoginRequest,
  emailCodeRequest,
  emailVerifyRequest,
  googleLoginRequest,
  passwordLoginRequest,
  setPasswordRequest,
} from '@turma/shared/schemas'
import type { Container } from '../container'
import { demoLoginAllowed } from '../lib/demo-rules'
import { currentPolicy } from '../lib/tenant-context'
import { AppError } from '../lib/errors'
import { parse } from '../lib/validate'
import { z } from 'zod'
import { requireSession, requireUser, SESSION_COOKIE, setSessionCookie } from '../plugins/auth'

/** Convite por link (spec 0025), opcional em qualquer forma de entrar por e-mail. */
const inviteField = z.object({ invite: z.string().max(100).optional() })
const inviteOf = (body: unknown) => inviteField.safeParse(body ?? {}).data?.invite

const CLAIM_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }
const EMAIL_REQUEST_RATE_LIMIT = { max: 5, timeWindow: '1 minute' }
const EMAIL_VERIFY_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }
const PASSWORD_RATE_LIMIT = { max: 10, timeWindow: '1 minute' }

export function authRoutes(app: FastifyInstance, c: Container) {
  app.post('/auth/google', async (request, reply) => {
    const { credential } = parse(googleLoginRequest, request.body)
    const identity = await c.google.verify(credential)
    const result = await c.authManager.login(identity, request.headers['user-agent'])
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.post('/auth/email/request', { config: { rateLimit: EMAIL_REQUEST_RATE_LIMIT } }, async (request) => {
    const { email } = parse(emailCodeRequest, request.body)
    await c.inviteManager.accept(inviteOf(request.body))
    await c.emailLoginManager.requestCode(email)
    return { sent: true }
  })

  app.post('/auth/email/verify', { config: { rateLimit: EMAIL_VERIFY_RATE_LIMIT } }, async (request, reply) => {
    const { email, code } = parse(emailVerifyRequest, request.body)
    const invite = await c.inviteManager.accept(inviteOf(request.body))
    const result = await c.emailLoginManager.verify(email, code, request.headers['user-agent'])
    await c.inviteManager.countUse(invite)
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.post('/auth/password/login', { config: { rateLimit: PASSWORD_RATE_LIMIT } }, async (request, reply) => {
    const { email, password } = parse(passwordLoginRequest, request.body)
    const result = await c.passwordManager.login(email, password, request.headers['user-agent'])
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.post('/auth/password/set', { config: { rateLimit: PASSWORD_RATE_LIMIT } }, async (request) => {
    const { user, session } = requireSession(request)
    const input = parse(setPasswordRequest, request.body)
    return { status: await c.passwordManager.setPassword(user, session, input) }
  })

  app.post('/auth/sessions/revoke-others', async (request) => {
    const { user, session } = requireSession(request)
    if (request.authStatus === 'needs_password') {
      throw new AppError('FORBIDDEN', 'Crie sua senha primeiro.')
    }
    return { revoked: await c.passwordManager.revokeOthers(user, session) }
  })

  /** Opções da tela de entrada que dependem do servidor (a mesma imagem serve produção e homologação). */
  app.get('/auth/options', async () => {
    const policy = currentPolicy()
    return {
      demo_login: demoLoginAllowed(c.config),
      // Nome e domínio do e-mail da turma do endereço (spec 0022): a tela de entrada mostra o da turma certa.
      cohort: policy
        ? {
            name: policy.displayName,
            tagline: policy.tagline,
            emailDomain: policy.emailDomain,
            // Marca da turma (spec 0026).
            color: policy.color,
            crest: policy.crest,
            initials: policy.initials,
            isDefault: policy.isDefault,
            logoUrl: policy.logoVersion ? `/cohort/logo?v=${policy.logoVersion}` : null,
          }
        : null,
    }
  })

  app.post('/auth/dev-login', async (request, reply) => {
    if (!demoLoginAllowed(c.config)) {
      throw new AppError('NOT_FOUND', 'Rota indisponível.')
    }
    const { email, name } = parse(devLoginRequest, request.body)
    const invite = await c.inviteManager.accept(inviteOf(request.body))
    const domain = email.split('@')[1]?.toLowerCase() ?? null
    const result = await c.authManager.login(
      { sub: `dev:${email.toLowerCase()}`, email, emailVerified: true, hostedDomain: domain, name, picture: null },
      request.headers['user-agent'],
    )
    await c.inviteManager.countUse(invite)
    setSessionCookie(reply, result.sessionToken, c)
    return { status: result.status }
  })

  app.post('/auth/claim', { config: { rateLimit: CLAIM_RATE_LIMIT } }, async (request) => {
    const user = requireUser(request)
    if (request.authStatus === 'needs_password') {
      throw new AppError('FORBIDDEN', 'Crie sua senha primeiro.')
    }
    const { codigo } = parse(claimRequest, request.body)
    return { status: await c.authManager.claim(user.id, codigo) }
  })

  app.get('/auth/me', async (request): Promise<MeResponse> => {
    const user = requireUser(request)
    const fresh = (await c.users.byId(user.id)) ?? user
    const studentRow = fresh.studentId ? await c.students.byId(fresh.studentId) : null
    const student = studentRow
      ? { id: studentRow.id, nome: studentRow.nome, groups: await c.catalogManager.studentGroups(studentRow.id) }
      : null
    return {
      status: await c.authManager.statusOf(fresh, request.session?.requiresPassword ?? false),
      hasPassword: await c.passwordManager.hasPassword(fresh.id),
      user: { id: fresh.id, email: fresh.email, name: fresh.name, avatarUrl: fresh.avatarUrl, role: fresh.role, preferences: resolvePreferences(fresh.preferences) },
      student,
    }
  })

  app.post('/auth/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE]
    if (token) {
      await c.sessions.revoke(token)
    }
    reply.clearCookie(SESSION_COOKIE, { path: '/' })
    return { ok: true }
  })
}
