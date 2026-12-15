import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { canPublish, isAdmin, type AuthStatus } from '@turma/shared'
import type { Container } from '../container'
import { AppError } from '../lib/errors'
import { shouldRenewSession } from '../lib/session-rules'
import type { CurrentSession } from '../managers/password-manager'
import type { UserRow } from '../repositories/types'

export const SESSION_COOKIE = 'tm_session'

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null
    authStatus: AuthStatus | null
    session: CurrentSession | null
  }
}

export function registerAuth(app: FastifyInstance, c: Container) {
  app.decorateRequest('user', null)
  app.decorateRequest('authStatus', null)
  app.decorateRequest('session', null)

  app.addHook('onRequest', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE]
    if (!token) {
      return
    }
    const session = await c.sessions.lookup(token)
    const user = session ? await c.users.byId(session.userId) : null
    // Conta de outra turma não vale neste endereço (com RLS ela nem aparece; aqui é a segunda trava).
    if (!session || !user || (user.cohortId && request.cohort && user.cohortId !== request.cohort.id)) {
      return
    }
    request.user = user
    request.session = { id: session.id, requiresPassword: session.requiresPassword }
    request.authStatus = await c.authManager.statusOf(user, session.requiresPassword)
    // Uso diário para o painel da plataforma (spec 0030); falha aqui não atrapalha a requisição.
    if (request.authStatus === 'active') c.activity.record(user.id).catch((err: unknown) => request.log.warn({ err }, 'uso diário: falha ao gravar'))
    // Validade conta do último uso (spec 0017): quem usa o site não é desconectado.
    if (!session.requiresPassword && shouldRenewSession(session.expiresAt, new Date(), c.config.SESSION_TTL_DAYS)) {
      await c.sessions.renew(session.id)
      setSessionCookie(reply, token, c)
    }
  })
}

export function setSessionCookie(reply: FastifyReply, token: string, c: Container) {
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: c.config.NODE_ENV === 'production',
    path: '/',
    maxAge: c.config.SESSION_TTL_DAYS * 86_400,
  })
}

export function requireUser(request: FastifyRequest): UserRow {
  if (!request.user) {
    throw new AppError('UNAUTHENTICATED', 'Faça login para continuar.')
  }
  return request.user
}

export function requireSession(request: FastifyRequest): { user: UserRow; session: CurrentSession } {
  const user = requireUser(request)
  if (!request.session) {
    throw new AppError('UNAUTHENTICATED', 'Faça login para continuar.')
  }
  return { user, session: request.session }
}

export function requireActive(request: FastifyRequest): UserRow {
  const user = requireUser(request)
  if (request.authStatus !== 'active') {
    throw new AppError('FORBIDDEN', 'Seu acesso ainda não foi liberado. Confirme sua matrícula.')
  }
  return user
}

export function requirePublisher(request: FastifyRequest): UserRow {
  const user = requireActive(request)
  if (!canPublish(user.role)) {
    throw new AppError('FORBIDDEN', 'Apenas líder, vice-líder ou admin.')
  }
  return user
}

export function requireAdmin(request: FastifyRequest): UserRow {
  const user = requireActive(request)
  if (!isAdmin(user.role)) {
    throw new AppError('FORBIDDEN', 'Apenas admin.')
  }
  return user
}
