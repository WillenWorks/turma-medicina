import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  emailDomainOf,
  groupTree,
  suggestFreeSlug,
  validateCohortRequest,
  type CohortRequestInput,
  type CohortRequestProblem,
} from '../lib/cohort-request-rules'
import { AppError } from '../lib/errors'
import { validateSlug } from '../lib/tenant-rules'
import type { CohortRequestRepository, CohortRequestRow } from '../repositories/cohort-request-repository'
import type { Mailer } from './email-login-manager'

const CODE_TTL_MS = 10 * 60_000
const RATE_WINDOW_MS = 60 * 60_000
const MAX_REQUESTS_PER_WINDOW = 5
const MAX_ATTEMPTS = 5
const INVALID_MESSAGE = 'Código inválido ou expirado. Comece o pedido de novo.'

const PROBLEM_MESSAGES: Record<CohortRequestProblem, string> = {
  nome: 'Informe seu nome.',
  email: 'Informe um e-mail válido.',
  email_pessoal: 'Use o e-mail institucional da faculdade (não Gmail, Hotmail etc.): é ele que define quem entra na turma.',
  instituicao: 'Informe a instituição.',
  curso: 'Informe o curso.',
  nome_turma: 'Informe o nome da turma.',
  slug_formato: 'Endereço: só letras minúsculas, números e hífen (até 40).',
  slug_reservado: 'Esse endereço é reservado. Escolha outro.',
  periodo: 'Período no formato 2027/1 ou 2027/2.',
  inicio: 'Data de início inválida.',
  subturmas: 'Informe de 1 a 12 turmas/subturmas, sem repetir (ex.: A, B, A1, A2).',
}

export interface PublicCohortRequest {
  id: string
  email: string
  name: string
  institution: string
  course: string
  cohortName: string
  slug: string
  url: string
  termLabel: string
  termStartsOn: string
  groups: string[]
  status: string
  createdAt: string
  decidedAt: string | null
  rejectReason: string | null
}

const randomCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0')

/** Cadastro self-service de turma (spec 0023): pedido → e-mail confirmado → aprovação do dono da plataforma. */
export class CohortRequestManager {
  constructor(
    private readonly deps: {
      repo: CohortRequestRepository
      mailer: Mailer
      secret: string
      platformAdmins: string[]
      baseDomain: string
      /** Ambiente de testes: devolve o código na resposta (não há e-mail configurado). */
      exposeCode: boolean
      onCreated?: (cohortId: string, slug: string) => void
      now?: () => Date
      generateCode?: () => string
    },
  ) {}

  private now() {
    return this.deps.now?.() ?? new Date()
  }

  private hash(id: string, code: string) {
    return createHash('sha256').update(`${this.deps.secret}:cohort-request:${id}:${code}`).digest('hex')
  }

  private urlOf(slug: string) {
    return `https://${slug}.${this.deps.baseDomain}`
  }

  isPlatformAdmin(email: string): boolean {
    return this.deps.platformAdmins.map((e) => e.toLowerCase()).includes(email.toLowerCase())
  }

  private requireAdmin(email: string) {
    if (!this.isPlatformAdmin(email)) {
      throw new AppError('FORBIDDEN', 'Só o responsável pela plataforma.')
    }
  }

  /** Endereço disponível? Se não, sugere o próximo livre. */
  async checkSlug(slug: string): Promise<{ available: boolean; suggestion: string | null; problem: string | null }> {
    const problem = validateSlug(slug)
    if (problem === 'formato') {
      return { available: false, suggestion: null, problem: PROBLEM_MESSAGES.slug_formato }
    }
    const taken = await this.deps.repo.takenSlugs(slug.replace(/-\d+$/, ''))
    const suggestion = suggestFreeSlug(slug, taken)
    return { available: suggestion === slug, suggestion: suggestion === slug ? null : suggestion, problem: null }
  }

  async start(raw: CohortRequestInput): Promise<{ id: string; demoCode?: string }> {
    const input: CohortRequestInput = {
      ...raw,
      email: raw.email.trim().toLowerCase(),
      name: raw.name.trim(),
      institution: raw.institution.trim(),
      course: raw.course.trim().toLowerCase(),
      cohortName: raw.cohortName.trim(),
      slug: raw.slug.trim().toLowerCase(),
      groups: raw.groups.map((g) => g.trim().toUpperCase()).filter(Boolean),
    }
    const problems = validateCohortRequest(input)
    if (problems.length > 0) {
      throw new AppError('VALIDATION', problems.map((p) => PROBLEM_MESSAGES[p]).join(' '))
    }
    const now = this.now()
    if ((await this.deps.repo.countSince(input.email, new Date(now.getTime() - RATE_WINDOW_MS))) >= MAX_REQUESTS_PER_WINDOW) {
      throw new AppError('RATE_LIMITED', 'Muitos pedidos com este e-mail. Espere uma hora e tente de novo.')
    }
    if (await this.deps.repo.hasPending(input.email)) {
      throw new AppError('CONFLICT', 'Já existe um pedido seu aguardando aprovação.')
    }
    const slug = await this.checkSlug(input.slug)
    if (!slug.available) {
      throw new AppError('CONFLICT', slug.suggestion ? `Esse endereço já está em uso. Que tal ${slug.suggestion}?` : 'Esse endereço já está em uso.')
    }
    const code = this.deps.generateCode?.() ?? randomCode()
    const id = randomUUID()
    await this.deps.repo.insert({ ...input, id, codeHash: this.hash(id, code), codeExpiresAt: new Date(now.getTime() + CODE_TTL_MS) })
    const sending = this.deps.mailer.send(
      input.email,
      `${code} é o código para confirmar o pedido da turma — MemoryMed`,
      `Seu código para confirmar o pedido da turma "${input.cohortName}" é: ${code}\n\nEle vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.`,
    )
    // Ambiente de testes (sem e-mail configurado): o código vai na resposta e a falha de envio não impede o teste.
    await (this.deps.exposeCode ? sending.catch(() => undefined) : sending)
    return this.deps.exposeCode ? { id, demoCode: code } : { id }
  }

  async verify(id: string, code: string): Promise<{ status: 'pending' }> {
    const row = await this.deps.repo.byId(id)
    const now = this.now()
    if (!row || row.status !== 'unverified' || !row.codeHash || !row.codeExpiresAt || row.codeExpiresAt <= now || row.codeAttempts >= MAX_ATTEMPTS) {
      throw new AppError('INVALID_CODE', INVALID_MESSAGE)
    }
    const expected = Buffer.from(row.codeHash, 'hex')
    const received = Buffer.from(this.hash(id, code.trim()), 'hex')
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
      await this.deps.repo.incrementAttempts(id)
      throw new AppError('INVALID_CODE', row.codeAttempts + 1 >= MAX_ATTEMPTS ? INVALID_MESSAGE : 'Código incorreto. Confira o e-mail e tente de novo.')
    }
    if (await this.deps.repo.hasPending(row.email)) {
      throw new AppError('CONFLICT', 'Já existe um pedido seu aguardando aprovação.')
    }
    const slug = await this.checkSlug(row.slug)
    if (!slug.available) {
      throw new AppError('CONFLICT', 'Esse endereço foi pedido por outra turma enquanto você confirmava. Comece de novo com outro.')
    }
    await this.deps.repo.markPending(id, now)
    for (const admin of this.deps.platformAdmins) {
      await this.deps.mailer
        .send(admin, `Pedido de turma: ${row.cohortName}`, `${row.name} (${row.email}) pediu a turma "${row.cohortName}" (${row.institution}) em ${this.urlOf(row.slug)}.`)
        .catch(() => undefined)
    }
    return { status: 'pending' }
  }

  async list(adminEmail: string): Promise<PublicCohortRequest[]> {
    this.requireAdmin(adminEmail)
    return (await this.deps.repo.listForReview(100)).map((r) => this.toPublic(r))
  }

  async approve(adminEmail: string, id: string): Promise<{ cohortId: string; url: string }> {
    this.requireAdmin(adminEmail)
    const row = await this.pending(id)
    const tree = groupTree(row.groups)
    // Turmas antes das subturmas: a subturma precisa do id da turma-mãe.
    const ordered = [...tree].sort((a, b) => (a.kind === b.kind ? a.sortOrder - b.sortOrder : a.kind === 'turma' ? -1 : 1))
    const cohortId = await this.deps.repo.approve(id, adminEmail.toLowerCase(), this.now(), {
      organizationName: row.institution,
      slug: row.slug,
      cohortName: row.cohortName,
      course: row.course,
      emailDomain: emailDomainOf(row.email),
      settings: { display_name: row.cohortName, tagline: `${row.institution}`, admin_emails: [row.email], lider_emails: [row.email] },
      termLabel: row.termLabel,
      periodNumber: 1,
      termStartsOn: row.termStartsOn,
      groups: ordered.map((g) => ({ ...g, name: g.kind === 'turma' ? `Turma ${g.code}` : `Subturma ${g.code}` })),
    })
    this.deps.onCreated?.(cohortId, row.slug)
    const url = this.urlOf(row.slug)
    await this.deps.mailer
      .send(
        row.email,
        `Sua turma ${row.cohortName} foi aprovada — MemoryMed`,
        `A turma "${row.cohortName}" foi aprovada. O endereço ${url} fica disponível assim que o certificado for emitido (em geral no mesmo dia). Entre com o seu e-mail ${row.email}: você já entra como líder.`,
      )
      .catch(() => undefined)
    return { cohortId, url }
  }

  async reject(adminEmail: string, id: string, reason: string): Promise<{ status: 'rejected' }> {
    this.requireAdmin(adminEmail)
    const row = await this.pending(id)
    await this.deps.repo.reject(id, adminEmail.toLowerCase(), reason.trim(), this.now())
    await this.deps.mailer
      .send(row.email, `Pedido da turma ${row.cohortName} — MemoryMed`, `O pedido da turma "${row.cohortName}" não foi aprovado.${reason.trim() ? `\n\nMotivo: ${reason.trim()}` : ''}`)
      .catch(() => undefined)
    return { status: 'rejected' }
  }

  private async pending(id: string): Promise<CohortRequestRow> {
    const row = await this.deps.repo.byId(id)
    if (!row || row.status !== 'pending') {
      throw new AppError('NOT_FOUND', 'Pedido não encontrado na fila.')
    }
    return row
  }

  private toPublic(r: CohortRequestRow): PublicCohortRequest {
    return {
      id: r.id,
      email: r.email,
      name: r.name,
      institution: r.institution,
      course: r.course,
      cohortName: r.cohortName,
      slug: r.slug,
      url: this.urlOf(r.slug),
      termLabel: r.termLabel,
      termStartsOn: r.termStartsOn,
      groups: r.groups,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      decidedAt: r.decidedAt?.toISOString() ?? null,
      rejectReason: r.rejectReason,
    }
  }
}
