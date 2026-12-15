import type { Role } from '@turma/shared'

export interface UserRow {
  id: string
  email: string
  googleSub: string | null
  name: string
  avatarUrl: string | null
  role: Role
  studentId: string | null
  /** Turma da conta (spec 0022). Opcional só para os testes de regras que montam UserRow à mão. */
  cohortId?: string
  /** JSON cru guardado (só o que a pessoa mudou); ler com resolvePreferences. */
  preferences?: Record<string, unknown>
}

export type NewUser = Omit<UserRow, 'id'>

export interface StudentRow {
  id: string
  codigo: string
  nome: string
  situacao: string
  linkedUserId: string | null
  /** Papel definido pelo admin na matrícula; vale quando a pessoa entra. */
  grantedRole?: Role | null
}

export interface UserRepository {
  byGoogleSub(sub: string): Promise<UserRow | null>
  byEmail(email: string): Promise<UserRow | null>
  byId(id: string): Promise<UserRow | null>
  insert(user: NewUser): Promise<UserRow>
  update(id: string, patch: Partial<NewUser> & { lastLoginAt?: Date }): Promise<UserRow>
}

export interface StudentRepository {
  byId(id: string): Promise<StudentRow | null>
  byCodigo(codigo: string): Promise<StudentRow | null>
  listActive(): Promise<StudentRow[]>
  link(studentId: string, userId: string): Promise<void>
}

export interface AccessRequestRepository {
  hasPending(userId: string): Promise<boolean>
  create(userId: string, codigo: string | null, reason: 'name_mismatch' | 'already_linked'): Promise<void>
}

export interface SessionRepository {
  /** Cria a sessão e devolve o token em claro (só o hash fica no banco). `restricted`: só serve para criar senha. */
  create(userId: string, userAgent?: string, options?: { restricted?: boolean }): Promise<string>
}

export interface SessionInfo {
  id: string
  userId: string
  expiresAt: Date
  requiresPassword: boolean
}

export interface PasswordRepository {
  has(userId: string): Promise<boolean>
  hashOf(userId: string): Promise<string | null>
  set(userId: string, passwordHash: string): Promise<void>
}

export interface LoginFailureRepository {
  countSince(email: string, since: Date): Promise<number>
  add(email: string): Promise<void>
  clear(email: string): Promise<void>
}
