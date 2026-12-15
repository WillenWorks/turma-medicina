import { mailLabel } from '../lib/cohort-policy'
import { APP_TIMEZONE, passwordProblem, type AuthStatus } from '@turma/shared'
import type { SetPasswordRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { currentPolicy } from '../lib/tenant-context'
import { burnPasswordCheck, hashPassword, verifyPassword } from '../lib/password-hash'
import { isLoginLocked, LOGIN_LOCK_WINDOW_MS } from '../lib/session-rules'
import type { LoginFailureRepository, PasswordRepository, UserRepository, UserRow } from '../repositories/types'
import type { AuthManager, LoginResult } from './auth-manager'
import type { Mailer } from './email-login-manager'

const INVALID_LOGIN = 'E-mail ou senha incorretos.'
const LOCKED = 'Muitas tentativas com este e-mail. Espere 15 minutos ou use "Esqueci a senha".'

export interface PasswordSessions {
  unrestrict(id: string): Promise<void>
  revokeOthers(userId: string, keepId: string): Promise<number>
}

/** Sessão da requisição atual, como o plugin de auth a encontrou. */
export interface CurrentSession {
  id: string
  requiresPassword: boolean
}

export class PasswordManager {
  private readonly defaultDomain: string

  constructor(
    private readonly deps: {
      passwords: PasswordRepository
      failures: LoginFailureRepository
      users: Pick<UserRepository, 'byEmail' | 'byId'>
      sessions: PasswordSessions
      auth: Pick<AuthManager, 'openSession' | 'statusOf'>
      mailer: Mailer
      allowedDomain: string
      log: (msg: string, err: unknown) => void
      now?: () => Date
    },
  ) {
    this.defaultDomain = deps.allowedDomain.toLowerCase()
  }

  /** Domínio da turma da requisição (spec 0022); sem contexto (testes), o do construtor. */
  private get allowedDomain(): string {
    const policy = currentPolicy()
    if (!policy) return this.defaultDomain
    if (!policy.emailDomain) {
      throw new AppError('DOMAIN_NOT_ALLOWED', 'Esta turma ainda não definiu o e-mail institucional. Fale com a liderança.')
    }
    return policy.emailDomain
  }

  private now() {
    return this.deps.now?.() ?? new Date()
  }

  async hasPassword(userId: string): Promise<boolean> {
    return this.deps.passwords.has(userId)
  }

  async login(rawEmail: string, password: string, userAgent?: string): Promise<LoginResult> {
    const email = rawEmail.trim().toLowerCase()
    // Conta de fora do domínio só existe se entrou por convite (spec 0025): aí a senha vale normalmente.
    if (!(await this.deps.users.byEmail(email)) && email.split('@')[1] !== this.allowedDomain) {
      throw new AppError('DOMAIN_NOT_ALLOWED', `Use seu e-mail institucional @${this.allowedDomain}.`)
    }
    const since = new Date(this.now().getTime() - LOGIN_LOCK_WINDOW_MS)
    if (isLoginLocked(await this.deps.failures.countSince(email, since))) {
      throw new AppError('RATE_LIMITED', LOCKED)
    }

    const user = await this.deps.users.byEmail(email)
    const hash = user ? await this.deps.passwords.hashOf(user.id) : null
    const ok = hash ? await verifyPassword(password, hash) : (await burnPasswordCheck(password), false)
    if (!user || !ok) {
      await this.deps.failures.add(email)
      throw new AppError('INVALID_CREDENTIALS', INVALID_LOGIN)
    }
    await this.deps.failures.clear(email)
    return this.deps.auth.openSession(user, userAgent)
  }

  /**
   * Criar (primeiro acesso), recriar (sessão restrita de "Esqueci a senha") ou trocar (pede a atual).
   * Recriar/trocar desconecta os outros aparelhos e avisa por e-mail.
   */
  async setPassword(user: UserRow, session: CurrentSession, input: SetPasswordRequest): Promise<AuthStatus> {
    const current = await this.deps.passwords.hashOf(user.id)
    if (current && !session.requiresPassword) {
      if (!input.currentPassword || !(await verifyPassword(input.currentPassword, current))) {
        throw new AppError('INVALID_CREDENTIALS', 'Senha atual incorreta.')
      }
    }
    const problem = passwordProblem(input.password, { name: user.name, email: user.email })
    if (problem) {
      throw new AppError('VALIDATION', problem)
    }
    if (current && (await verifyPassword(input.password, current))) {
      throw new AppError('VALIDATION', 'A senha nova precisa ser diferente da atual.')
    }

    await this.deps.passwords.set(user.id, await hashPassword(input.password))
    if (session.requiresPassword) {
      await this.deps.sessions.unrestrict(session.id)
    }
    await this.deps.failures.clear(user.email)
    if (current) {
      await this.deps.sessions.revokeOthers(user.id, session.id)
      await this.notifyChange(user)
    }
    return this.deps.auth.statusOf(user)
  }

  async revokeOthers(user: UserRow, session: CurrentSession): Promise<number> {
    return this.deps.sessions.revokeOthers(user.id, session.id)
  }

  /** Falha no e-mail não desfaz a troca de senha; fica no log. */
  private async notifyChange(user: UserRow): Promise<void> {
    const when = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: APP_TIMEZONE }).format(this.now())
    const text =
      `A senha do site da turma ${mailLabel(currentPolicy())} foi alterada em ${when}. Os outros aparelhos foram desconectados.\n\n` +
      'Se não foi você, use "Esqueci a senha" na tela de entrada e avise a liderança da turma.'
    await this.deps.mailer.send(user.email, `Sua senha foi alterada — ${mailLabel(currentPolicy())}`, text).catch((err: unknown) => {
      this.deps.log('Falha ao avisar troca de senha', err)
    })
  }
}
