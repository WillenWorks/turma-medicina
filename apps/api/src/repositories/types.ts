import type { Role } from '@turma/shared'

export interface UserRow {
  id: string
  email: string
  googleSub: string | null
  name: string
  avatarUrl: string | null
  role: Role
  studentId: string | null
  notifyEmail?: boolean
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
  /** Cria a sessão e devolve o token em claro (só o hash fica no banco). */
  create(userId: string, userAgent?: string): Promise<string>
}
