import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { canPublish, isAdmin, type AuthStatus } from '@turma/shared'
import type { Container } from '../container'
import { AppError } from '../lib/errors'
import type { UserRow } from '../repositories/types'

export const SESSION_COOKIE = 'tm_session'

declare module 'fastify' {
  interface FastifyRequest {
    user: UserRow | null
    authStatus: AuthStatus | null
  }
}

export function registerAuth(app: FastifyInstance, c: Container) {
  app.decorateRequest('user', null)
  app.decorateRequest('authStatus', null)

  app.addHook('onRequest', async (request) => {
    const token = request.cookies[SESSION_COOKIE]
    if (!token) {
      return
    }
    const userId = await c.sessions.userIdForToken(token)
    const user = userId ? await c.users.byId(userId) : null
    if (user) {
      request.user = user
      request.authStatus = await c.authManager.statusOf(user)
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
