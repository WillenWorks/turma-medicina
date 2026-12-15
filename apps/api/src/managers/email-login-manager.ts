import { escapeHtml } from '../lib/html'
import { mailLabel } from '../lib/cohort-policy'
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { AppError } from '../lib/errors'
import { currentPolicy, isInvited } from '../lib/tenant-context'
import { nameFromInstitutionalEmail } from '../lib/names'
import type { GoogleIdentity, LoginMethod, LoginResult } from './auth-manager'

const CODE_TTL_MS = 10 * 60_000
const RATE_WINDOW_MS = 15 * 60_000
const MAX_CODES_PER_WINDOW = 5
const MAX_ATTEMPTS = 5
const CODE_DIGITS = 6
const INVALID_MESSAGE = 'Código inválido ou expirado. Peça um novo código.'

export interface EmailCodeRepository {
  countSince(email: string, since: Date): Promise<number>
  insert(email: string, codeHash: string, expiresAt: Date): Promise<void>
  latestActive(email: string, now: Date): Promise<{ id: string; codeHash: string; attempts: number } | null>
  incrementAttempts(id: string): Promise<void>
  consume(id: string): Promise<void>
}

export interface Mailer {
  send(to: string, subject: string, text: string, html?: string): Promise<void>
}

const randomCode = () => String(randomInt(0, 10 ** CODE_DIGITS)).padStart(CODE_DIGITS, '0')

export class EmailLoginManager {
  private readonly defaultDomain: string

  constructor(
    private readonly deps: {
      codes: EmailCodeRepository
      mailer: Mailer
      login: (identity: GoogleIdentity, userAgent?: string, method?: LoginMethod) => Promise<LoginResult>
      allowedDomain: string
      secret: string
      now?: () => Date
      generateCode?: () => string
      /** Conta que já existe nesta turma (entrou por convite, spec 0025) passa sem conferir o domínio. */
      knownEmail?: (email: string) => Promise<boolean>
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

  private hash(email: string, code: string) {
    return createHash('sha256').update(`${this.deps.secret}:${email}:${code}`).digest('hex')
  }

  private async normalize(email: string) {
    const clean = email.trim().toLowerCase()
    // Convite da turma (spec 0025) ou conta que já entrou por convite: qualquer domínio.
    if (isInvited() || (await this.deps.knownEmail?.(clean))) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new AppError('VALIDATION', 'E-mail inválido.')
      return clean
    }
    if (clean.split('@')[1] !== this.allowedDomain) {
      throw new AppError('DOMAIN_NOT_ALLOWED', `Use seu e-mail institucional @${this.allowedDomain}.`)
    }
    return clean
  }

  async requestCode(rawEmail: string): Promise<void> {
    const email = await this.normalize(rawEmail)
    const now = this.now()
    const recent = await this.deps.codes.countSince(email, new Date(now.getTime() - RATE_WINDOW_MS))
    if (recent >= MAX_CODES_PER_WINDOW) {
      throw new AppError('RATE_LIMITED', 'Muitos códigos pedidos. Espere 15 minutos e tente de novo.')
    }
    const code = this.deps.generateCode?.() ?? randomCode()
    await this.deps.codes.insert(email, this.hash(email, code), new Date(now.getTime() + CODE_TTL_MS))
    await this.deps.mailer.send(
      email,
      `${code} é seu código de acesso — ${mailLabel(currentPolicy())}`,
      `Seu código para entrar no site da turma é: ${code}\n\nEle vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.`,
      `<p>Seu código para entrar no site da turma ${escapeHtml(mailLabel(currentPolicy()))}:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>Vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.</p>`,
    )
  }

  async verify(rawEmail: string, code: string, userAgent?: string): Promise<LoginResult> {
    const email = await this.normalize(rawEmail)
    const active = await this.deps.codes.latestActive(email, this.now())
    if (!active || active.attempts >= MAX_ATTEMPTS) {
      throw new AppError('INVALID_CODE', INVALID_MESSAGE)
    }
    const expected = Buffer.from(active.codeHash, 'hex')
    const received = Buffer.from(this.hash(email, code.trim()), 'hex')
    if (!timingSafeEqual(expected, received)) {
      await this.deps.codes.incrementAttempts(active.id)
      throw new AppError('INVALID_CODE', active.attempts + 1 >= MAX_ATTEMPTS ? INVALID_MESSAGE : 'Código incorreto. Confira o e-mail e tente de novo.')
    }
    await this.deps.codes.consume(active.id)
    // Receber o código na caixa institucional prova a posse do e-mail — equivale ao claim `hd` do Google.
    return this.deps.login(
      {
        sub: `email:${email}`,
        email,
        emailVerified: true,
        hostedDomain: email.split('@')[1] ?? null,
        name: nameFromInstitutionalEmail(email) || email,
        picture: null,
      },
      userAgent,
      'code',
    )
  }
}
