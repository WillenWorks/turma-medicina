import { STUDENT_STATUS_ACTIVE, type AuthStatus, type Role } from '@turma/shared'
import { buildRoleGrants } from '../lib/cohort-policy'
import { AppError } from '../lib/errors'
import { currentPolicy, isInvited } from '../lib/tenant-context'
import { findUniqueStudentMatch, namesCompatible } from '../lib/names'
import type {
  AccessRequestRepository,
  PasswordRepository,
  SessionRepository,
  StudentRepository,
  StudentRow,
  UserRepository,
  UserRow,
} from '../repositories/types'

export interface GoogleIdentity {
  sub: string
  email: string
  emailVerified: boolean
  /** Claim `hd`: só existe para contas Google Workspace do domínio. */
  hostedDomain: string | null
  name: string
  picture: string | null
}

export interface AuthRepositories {
  users: UserRepository
  students: StudentRepository
  accessRequests: AccessRequestRepository
  sessions: SessionRepository
  passwords: Pick<PasswordRepository, 'has'>
}

/** `code`: login pelo código do e-mail — para quem já tem senha, só abre a sessão restrita de "Esqueci a senha". */
export type LoginMethod = 'google' | 'code'

/** Papéis definidos por e-mail no .env (ADMIN_EMAILS, LIDER_EMAILS, VICE_LIDER_EMAILS). */
export type RoleGrants = Record<Exclude<Role, 'aluno'>, string[]>


export interface LoginResult {
  user: UserRow
  status: AuthStatus
  sessionToken: string
}

export class AuthManager {
  private readonly repos: AuthRepositories
  private readonly defaultDomain: string
  private readonly defaultGrants: Map<string, Role>

  constructor(opts: { repos: AuthRepositories; allowedDomain: string; roleGrants: RoleGrants }) {
    this.repos = opts.repos
    this.defaultDomain = opts.allowedDomain.toLowerCase()
    this.defaultGrants = buildRoleGrants(opts.roleGrants)
  }

  /** Domínio e papéis da turma da requisição (spec 0022); sem contexto (testes), os do construtor. */
  private get allowedDomain(): string {
    const policy = currentPolicy()
    if (!policy) return this.defaultDomain
    if (!policy.emailDomain) {
      throw new AppError('DOMAIN_NOT_ALLOWED', 'Esta turma ainda não definiu o e-mail institucional. Fale com a liderança.')
    }
    return policy.emailDomain
  }

  private get grants(): Map<string, Role> {
    return currentPolicy()?.roleGrants ?? this.defaultGrants
  }

  async login(identity: GoogleIdentity, userAgent?: string, method: LoginMethod = 'google'): Promise<LoginResult> {
    const existing =
      (await this.repos.users.byGoogleSub(identity.sub)) ?? (await this.repos.users.byEmail(identity.email))
    // Quem entrou por convite (e-mail de fora do domínio, spec 0025) continua entrando sem o convite.
    const cohortDomain = currentPolicy() ? currentPolicy()?.emailDomain : this.defaultDomain
    const guest = Boolean(existing && existing.email.split('@')[1] !== cohortDomain && identity.emailVerified)
    if (!guest) this.assertInstitutional(identity)

    const granted = this.grants.get(identity.email.toLowerCase())

    const user = existing
      ? await this.repos.users.update(existing.id, {
          googleSub: identity.sub,
          name: identity.name,
          avatarUrl: identity.picture,
          lastLoginAt: new Date(),
          ...(granted && granted !== existing.role ? { role: granted } : {}),
        })
      : await this.repos.users.insert({
          email: identity.email.toLowerCase(),
          googleSub: identity.sub,
          name: identity.name,
          avatarUrl: identity.picture,
          role: granted ?? 'aluno',
          studentId: null,
        })

    const linked = user.studentId ? user : await this.tryAutoLink(user)
    await this.assertStudentActive(linked)

    const restricted = method === 'code' && (await this.repos.passwords.has(linked.id))
    const sessionToken = await this.repos.sessions.create(linked.id, userAgent, { restricted })
    return { user: linked, status: await this.statusOf(linked, restricted), sessionToken }
  }

  /** Login por senha (a senha já foi conferida por quem chama). */
  async openSession(user: UserRow, userAgent?: string): Promise<LoginResult> {
    await this.assertStudentActive(user)
    const fresh = await this.repos.users.update(user.id, { lastLoginAt: new Date() })
    const sessionToken = await this.repos.sessions.create(fresh.id, userAgent)
    return { user: fresh, status: await this.statusOf(fresh), sessionToken }
  }

  async claim(userId: string, codigo: string): Promise<AuthStatus> {
    const user = await this.repos.users.byId(userId)
    if (!user) {
      throw new AppError('UNAUTHENTICATED', 'Sessão inválida. Entre novamente.')
    }
    if (user.studentId) {
      return this.statusOf(user)
    }

    const student = await this.repos.students.byCodigo(codigo.trim())
    if (!student) {
      throw new AppError('STUDENT_NOT_FOUND', 'Matrícula não encontrada no relatório da turma. Confira o número.')
    }
    if (student.situacao !== STUDENT_STATUS_ACTIVE) {
      throw new AppError('STUDENT_INACTIVE', 'Esta matrícula não está com situação "cursando".')
    }
    if (student.linkedUserId && student.linkedUserId !== user.id) {
      await this.repos.accessRequests.create(user.id, codigo, 'already_linked')
      return 'pending_approval'
    }
    if (!namesCompatible(user.name, student.nome)) {
      await this.repos.accessRequests.create(user.id, codigo, 'name_mismatch')
      return 'pending_approval'
    }

    await this.link(user, student)
    return 'active'
  }

  async statusOf(user: UserRow, restrictedSession = false): Promise<AuthStatus> {
    // Senha obrigatória (spec 0017): vem antes da matrícula — quem parar no meio já volta com e-mail + senha.
    if (restrictedSession || !(await this.repos.passwords.has(user.id))) {
      return 'needs_password'
    }
    if (user.studentId || user.role !== 'aluno') {
      return 'active'
    }
    return (await this.repos.accessRequests.hasPending(user.id)) ? 'pending_approval' : 'needs_claim'
  }

  private assertInstitutional(identity: GoogleIdentity): void {
    // Convite da turma (spec 0025): qualquer domínio, desde que o e-mail tenha sido confirmado.
    if (isInvited()) {
      if (!identity.emailVerified) throw new AppError('EMAIL_NOT_VERIFIED', 'Confirme o e-mail para entrar.')
      return
    }
    const domain = identity.email.split('@')[1]?.toLowerCase()
    // `hd` garante que é conta Workspace do domínio, não um Gmail com e-mail alternativo.
    if (domain !== this.allowedDomain || identity.hostedDomain?.toLowerCase() !== this.allowedDomain) {
      throw new AppError('DOMAIN_NOT_ALLOWED', `Use seu e-mail institucional @${this.allowedDomain}.`)
    }
    if (!identity.emailVerified) {
      throw new AppError('EMAIL_NOT_VERIFIED', 'Seu e-mail Google ainda não foi verificado.')
    }
  }

  private async tryAutoLink(user: UserRow): Promise<UserRow> {
    const active = await this.repos.students.listActive()
    const match = findUniqueStudentMatch(user.name, active)
    if (!match || match.linkedUserId) {
      return user
    }
    return this.link(user, match)
  }

  private async link(user: UserRow, student: StudentRow): Promise<UserRow> {
    await this.repos.students.link(student.id, user.id)
    // Papel definido pelo admin na matrícula (ex.: vice-líder) vale assim que a pessoa entra.
    const role = user.role === 'aluno' && student.grantedRole ? student.grantedRole : undefined
    return this.repos.users.update(user.id, { studentId: student.id, ...(role ? { role } : {}) })
  }

  private async assertStudentActive(user: UserRow): Promise<void> {
    if (!user.studentId || user.role !== 'aluno') {
      return
    }
    const student = await this.repos.students.byId(user.studentId)
    if (student && student.situacao !== STUDENT_STATUS_ACTIVE) {
      throw new AppError('STUDENT_INACTIVE', 'Sua matrícula não está com situação "cursando".')
    }
  }
}
