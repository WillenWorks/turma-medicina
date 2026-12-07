import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Db } from '../db/client'
import { accessRequests, classGroups, sessions, studentGroups, students, users } from '../db/schema'

const linkedUser = alias(users, 'linked_user')

export class DefaultAdminRepository {
  constructor(private readonly db: Db) {}

  pendingRequests() {
    return this.db
      .select({
        id: accessRequests.id,
        createdAt: accessRequests.createdAt,
        reason: accessRequests.reason,
        informedCodigo: accessRequests.informedCodigo,
        userId: users.id,
        userName: users.name,
        userEmail: users.email,
        studentId: students.id,
        studentNome: students.nome,
        linkedToName: linkedUser.name,
      })
      .from(accessRequests)
      .innerJoin(users, eq(users.id, accessRequests.userId))
      .leftJoin(students, and(eq(students.codigo, accessRequests.informedCodigo), isNull(students.deletedAt)))
      .leftJoin(linkedUser, eq(linkedUser.id, students.linkedUserId))
      .where(and(eq(accessRequests.status, 'pending'), isNull(accessRequests.deletedAt)))
      .orderBy(asc(accessRequests.createdAt))
  }

  async requestById(id: string) {
    const [row] = await this.db
      .select()
      .from(accessRequests)
      .where(and(eq(accessRequests.id, id), isNull(accessRequests.deletedAt)))
    return row ?? null
  }

  /** Aprova: (opcionalmente) tira a matrícula da conta antiga, vincula à nova e fecha os pedidos — tudo junto. */
  async approve(input: { requestId: string; userId: string; studentId: string; reviewerId: string; previousUserId: string | null }) {
    await this.db.transaction(async (tx) => {
      const now = new Date()
      if (input.previousUserId) {
        await tx.update(users).set({ studentId: null }).where(eq(users.id, input.previousUserId))
        await tx.update(sessions).set({ deletedAt: now }).where(and(eq(sessions.userId, input.previousUserId), isNull(sessions.deletedAt)))
      }
      await tx.update(students).set({ linkedUserId: input.userId, linkedAt: now }).where(eq(students.id, input.studentId))
      await tx.update(users).set({ studentId: input.studentId }).where(eq(users.id, input.userId))
      await tx
        .update(accessRequests)
        .set({ status: 'approved', reviewedBy: input.reviewerId, reviewedAt: now })
        .where(and(eq(accessRequests.userId, input.userId), eq(accessRequests.status, 'pending')))
    })
  }

  async reject(requestId: string, reviewerId: string) {
    await this.db
      .update(accessRequests)
      .set({ status: 'rejected', reviewedBy: reviewerId, reviewedAt: new Date() })
      .where(eq(accessRequests.id, requestId))
  }

  users() {
    return this.db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        role: users.role,
        lastLoginAt: users.lastLoginAt,
        studentId: students.id,
        studentNome: students.nome,
        studentCodigo: students.codigo,
      })
      .from(users)
      .leftJoin(students, eq(students.id, users.studentId))
      .where(isNull(users.deletedAt))
      .orderBy(asc(users.name))
  }

  async setStudentGrantedRole(studentId: string, role: string | null) {
    await this.db.update(students).set({ grantedRole: role }).where(eq(students.id, studentId))
  }

  async adminCount(): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(and(eq(users.role, 'admin'), isNull(users.deletedAt)))
    return row?.n ?? 0
  }

  async setRole(userId: string, role: string) {
    await this.db.update(users).set({ role }).where(eq(users.id, userId))
  }

  async unlinkStudent(userId: string) {
    await this.db.transaction(async (tx) => {
      await tx.update(students).set({ linkedUserId: null, linkedAt: null }).where(eq(students.linkedUserId, userId))
      await tx.update(users).set({ studentId: null }).where(eq(users.id, userId))
    })
  }

  async revokeSessions(userId: string) {
    await this.db.update(sessions).set({ deletedAt: new Date() }).where(and(eq(sessions.userId, userId), isNull(sessions.deletedAt)))
  }

  roster(termId: string) {
    return this.db
      .select({
        id: students.id,
        codigo: students.codigo,
        nome: students.nome,
        situacao: students.situacao,
        subgroupCode: classGroups.code,
        linkedUserId: linkedUser.id,
        linkedEmail: linkedUser.email,
        linkedRole: linkedUser.role,
        grantedRole: students.grantedRole,
      })
      .from(students)
      .leftJoin(studentGroups, and(eq(studentGroups.studentId, students.id), isNull(studentGroups.deletedAt)))
      .leftJoin(
        classGroups,
        and(eq(classGroups.id, studentGroups.groupId), eq(classGroups.kind, 'subturma'), eq(classGroups.termId, termId)),
      )
      .leftJoin(linkedUser, eq(linkedUser.id, students.linkedUserId))
      .where(isNull(students.deletedAt))
      .orderBy(asc(students.nome), desc(classGroups.code))
  }
}
