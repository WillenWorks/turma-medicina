import { timingSafeEqual } from 'node:crypto'
import { passwordProblem } from '@turma/shared'
import { AppError } from '../lib/errors'
import { burnPasswordCheck, hashPassword, verifyPassword } from '../lib/password-hash'
import { isLoginLocked, LOGIN_LOCK_WINDOW_MS } from '../lib/session-rules'
import type { LoginFailureRepository, PasswordRepository, UserRepository } from '../repositories/types'
import type { AuthManager, LoginResult } from './auth-manager'

/** Conta do acesso geral: não é e-mail de ninguém (o domínio .local não recebe e-mail). */
export const GENERAL_ACCESS_EMAIL = 'adminmed@memorymed.local'

const INVALID = 'Usuário ou senha incorretos.'

const sameText = (a: string, b: string) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/**
 * Acesso geral da plataforma de testes (pedido do Willen, 15/12/2026): um usuário fixo (ex.: AdminMed) com uma senha
 * definida no primeiro acesso. Quem entra é admin da turma padrão e dono da plataforma (aprova pedidos de turma).
 * O primeiro acesso exige o código de configuração do servidor, para ninguém mais definir a senha antes.
 */
export class GeneralAccessManager {
  constructor(
    private readonly deps: {
      login: string
      setupToken: string
      users: Pick<UserRepository, 'byEmail' | 'insert'>
      passwords: PasswordRepository
      failures: LoginFailureRepository
      auth: Pick<AuthManager, 'openSession'>
      now?: () => Date
    },
  ) {}

  get enabled(): boolean {
    return this.deps.login.trim() !== ''
  }

  isGeneralAccount(email: string): boolean {
    return this.enabled && email.toLowerCase() === GENERAL_ACCESS_EMAIL
  }

  async status(): Promise<{ enabled: boolean; configured: boolean; login: string | null }> {
    if (!this.enabled) return { enabled: false, configured: false, login: null }
    const user = await this.deps.users.byEmail(GENERAL_ACCESS_EMAIL)
    return { enabled: true, configured: Boolean(user && (await this.deps.passwords.has(user.id))), login: this.deps.login }
  }

  private requireEnabled() {
    if (!this.enabled) throw new AppError('NOT_FOUND', 'Rota indisponível.')
  }

  async setup(token: string, password: string, userAgent?: string): Promise<LoginResult> {
    this.requireEnabled()
    if ((await this.status()).configured) {
      throw new AppError('CONFLICT', 'A senha geral já foi definida. Entre com ela.')
    }
    if (!this.deps.setupToken || !sameText(token.trim(), this.deps.setupToken)) {
      throw new AppError('FORBIDDEN', 'Código de configuração incorreto.')
    }
    const problem = passwordProblem(password, { name: this.deps.login, email: GENERAL_ACCESS_EMAIL })
    if (problem) throw new AppError('VALIDATION', problem)
    const user =
      (await this.deps.users.byEmail(GENERAL_ACCESS_EMAIL)) ??
      (await this.deps.users.insert({ email: GENERAL_ACCESS_EMAIL, googleSub: null, name: this.deps.login, avatarUrl: null, role: 'admin', studentId: null }))
    await this.deps.passwords.set(user.id, await hashPassword(password))
    return this.deps.auth.openSession(user, userAgent)
  }

  async login(login: string, password: string, userAgent?: string): Promise<LoginResult> {
    this.requireEnabled()
    const since = new Date((this.deps.now?.() ?? new Date()).getTime() - LOGIN_LOCK_WINDOW_MS)
    if (isLoginLocked(await this.deps.failures.countSince(GENERAL_ACCESS_EMAIL, since))) {
      throw new AppError('RATE_LIMITED', 'Muitas tentativas. Espere 15 minutos.')
    }
    const user = await this.deps.users.byEmail(GENERAL_ACCESS_EMAIL)
    const hash = user ? await this.deps.passwords.hashOf(user.id) : null
    const okLogin = login.trim().toLowerCase() === this.deps.login.toLowerCase()
    const ok = hash ? await verifyPassword(password, hash) : (await burnPasswordCheck(password), false)
    if (!user || !okLogin || !ok) {
      await this.deps.failures.add(GENERAL_ACCESS_EMAIL)
      throw new AppError('INVALID_CREDENTIALS', INVALID)
    }
    await this.deps.failures.clear(GENERAL_ACCESS_EMAIL)
    return this.deps.auth.openSession(user, userAgent)
  }
}
