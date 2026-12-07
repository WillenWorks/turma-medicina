import type { AccessRequestResponse, AdminUserResponse, Role, RosterStudentResponse } from '@turma/shared'
import type { ReviewAccessRequest } from '@turma/shared/schemas'
import { checkRoleChange } from '../lib/admin-rules'
import { AppError } from '../lib/errors'
import type { DefaultAdminRepository } from '../repositories/admin-repository'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { StudentRepository, UserRepository, UserRow } from '../repositories/types'

export class AdminManager {
  constructor(
    private readonly adminRepo: DefaultAdminRepository,
    private readonly users: UserRepository,
    private readonly students: StudentRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
  ) {}

  async accessRequests(): Promise<AccessRequestResponse[]> {
    const rows = await this.adminRepo.pendingRequests()
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      reason: r.reason as AccessRequestResponse['reason'],
      user: { id: r.userId, name: r.userName, email: r.userEmail },
      informedCodigo: r.informedCodigo,
      student: r.studentId && r.studentNome ? { id: r.studentId, nome: r.studentNome, linkedToName: r.linkedToName } : null,
    }))
  }

  async review(admin: UserRow, requestId: string, input: ReviewAccessRequest) {
    const request = await this.adminRepo.requestById(requestId)
    if (!request || request.status !== 'pending') {
      throw new AppError('NOT_FOUND', 'Pedido não encontrado ou já revisado.')
    }
    if (!input.approve) {
      await this.adminRepo.reject(requestId, admin.id)
      return { status: 'rejected' }
    }

    const student = input.studentId
      ? await this.students.byId(input.studentId)
      : request.informedCodigo
        ? await this.students.byCodigo(request.informedCodigo)
        : null
    if (!student) {
      throw new AppError('VALIDATION', 'Escolha o aluno do relatório para vincular.', [{ field: 'student_id', message: 'obrigatório' }])
    }
    const previousUserId = student.linkedUserId && student.linkedUserId !== request.userId ? student.linkedUserId : null
    if (previousUserId && !input.reassign) {
      const previous = await this.users.byId(previousUserId)
      throw new AppError('CONFLICT', `Essa matrícula já está vinculada a ${previous?.email ?? 'outra conta'}. Confirme a troca para continuar.`)
    }
    await this.adminRepo.approve({ requestId, userId: request.userId, studentId: student.id, reviewerId: admin.id, previousUserId })
    return { status: 'approved' }
  }

  async usersList(): Promise<AdminUserResponse[]> {
    const rows = await this.adminRepo.users()
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      role: r.role as Role,
      lastLoginAt: r.lastLoginAt?.toISOString() ?? null,
      student: r.studentId && r.studentNome && r.studentCodigo ? { id: r.studentId, nome: r.studentNome, codigo: r.studentCodigo } : null,
    }))
  }

  async setRole(admin: UserRow, userId: string, role: Role) {
    const target = await this.requireUser(userId)
    const blocked = checkRoleChange({ actorId: admin.id, targetId: target.id, currentRole: target.role, newRole: role, adminCount: await this.adminRepo.adminCount() })
    if (blocked) {
      throw new AppError('FORBIDDEN', blocked)
    }
    await this.adminRepo.setRole(userId, role)
    return { role }
  }

  async unlink(admin: UserRow, userId: string) {
    const target = await this.requireUser(userId)
    if (target.id === admin.id) {
      throw new AppError('FORBIDDEN', 'Você não pode desvincular a sua própria matrícula.')
    }
    await this.adminRepo.unlinkStudent(userId)
    await this.adminRepo.revokeSessions(userId)
    return { unlinked: true }
  }

  async revokeSessions(admin: UserRow, userId: string) {
    const target = await this.requireUser(userId)
    if (target.id === admin.id) {
      throw new AppError('FORBIDDEN', 'Para sair, use o botão "Sair".')
    }
    await this.adminRepo.revokeSessions(userId)
    return { revoked: true }
  }

  /** Papel pela matrícula: vale já para quem tem conta e fica guardado para quem ainda não entrou. */
  async setStudentRole(admin: UserRow, studentId: string, role: Role) {
    const student = await this.students.byId(studentId)
    if (!student) {
      throw new AppError('NOT_FOUND', 'Aluno não encontrado.')
    }
    if (student.linkedUserId) {
      await this.setRole(admin, student.linkedUserId, role)
    }
    await this.adminRepo.setStudentGrantedRole(studentId, role === 'aluno' ? null : role)
    return { role }
  }

  async roster(): Promise<RosterStudentResponse[]> {
    const term = await this.catalogRepo.currentTerm()
    if (!term) {
      return []
    }
    const rows = await this.adminRepo.roster(term.id)
    // Cada aluno aparece numa linha por turma; fica a que traz a subturma.
    const byId = new Map<string, RosterStudentResponse>()
    for (const r of rows) {
      const current = byId.get(r.id)
      if (!current || (!current.subgroupCode && r.subgroupCode)) {
        byId.set(r.id, {
          id: r.id,
          codigo: r.codigo,
          nome: r.nome,
          situacao: r.situacao,
          subgroupCode: r.subgroupCode,
          linkedUser: r.linkedUserId && r.linkedEmail ? { id: r.linkedUserId, email: r.linkedEmail } : null,
          role: (r.linkedRole ?? r.grantedRole ?? 'aluno') as Role,
        })
      }
    }
    return [...byId.values()]
  }

  private async requireUser(id: string) {
    const user = await this.users.byId(id)
    if (!user) {
      throw new AppError('NOT_FOUND', 'Usuário não encontrado.')
    }
    return user
  }
}
