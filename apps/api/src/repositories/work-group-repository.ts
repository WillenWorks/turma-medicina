import { and, desc, eq, inArray, isNull, ne } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classSessions, scheduleSlots, workGroupMembers, workGroups } from '../db/schema'

/** Outro aluno entrou no mesmo instante: o índice único (session_id, student_id) recusou. */
export class MembershipConflictError extends Error {}

const UNIQUE_VIOLATION = '23505'

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } }
  return e?.code === UNIQUE_VIOLATION || e?.cause?.code === UNIQUE_VIOLATION
}

export class DefaultWorkGroupRepository {
  constructor(private readonly db: Db) {}

  groupsOfSession(sessionId: string) {
    return this.db
      .select({ id: workGroups.id, name: workGroups.name, createdBy: workGroups.createdBy })
      .from(workGroups)
      .where(and(eq(workGroups.sessionId, sessionId), isNull(workGroups.deletedAt)))
      .orderBy(workGroups.createdAt)
  }

  membersOfSession(sessionId: string) {
    return this.db
      .select({ groupId: workGroupMembers.workGroupId, studentId: workGroupMembers.studentId })
      .from(workGroupMembers)
      .where(and(eq(workGroupMembers.sessionId, sessionId), isNull(workGroupMembers.deletedAt)))
      .orderBy(workGroupMembers.createdAt)
  }

  membersOfGroup(groupId: string) {
    return this.db
      .select({ studentId: workGroupMembers.studentId })
      .from(workGroupMembers)
      .where(and(eq(workGroupMembers.workGroupId, groupId), isNull(workGroupMembers.deletedAt)))
  }

  async groupById(id: string) {
    const [row] = await this.db
      .select({ id: workGroups.id, sessionId: workGroups.sessionId, name: workGroups.name, createdBy: workGroups.createdBy })
      .from(workGroups)
      .where(and(eq(workGroups.id, id), isNull(workGroups.deletedAt)))
    return row ?? null
  }

  async create(input: { sessionId: string; name: string; createdBy: string; studentIds: string[] }): Promise<string> {
    try {
      return await this.db.transaction(async (tx) => {
        const [group] = await tx
          .insert(workGroups)
          .values({ sessionId: input.sessionId, name: input.name, createdBy: input.createdBy })
          .returning({ id: workGroups.id })
        if (!group) {
          throw new Error('insert work_groups não retornou linha')
        }
        await tx.insert(workGroupMembers).values(
          input.studentIds.map((studentId) => ({ workGroupId: group.id, sessionId: input.sessionId, studentId, addedBy: input.createdBy })),
        )
        return group.id
      })
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new MembershipConflictError()
      }
      throw err
    }
  }

  async addMembers(groupId: string, sessionId: string, studentIds: string[], addedBy: string): Promise<void> {
    try {
      await this.db.insert(workGroupMembers).values(studentIds.map((studentId) => ({ workGroupId: groupId, sessionId, studentId, addedBy })))
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new MembershipConflictError()
      }
      throw err
    }
  }

  /** Remove o membro; se o grupo ficar vazio, o grupo some junto. */
  async removeMember(groupId: string, studentId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const now = new Date()
      await tx
        .update(workGroupMembers)
        .set({ deletedAt: now })
        .where(and(eq(workGroupMembers.workGroupId, groupId), eq(workGroupMembers.studentId, studentId), isNull(workGroupMembers.deletedAt)))
      const left = await tx
        .select({ id: workGroupMembers.id })
        .from(workGroupMembers)
        .where(and(eq(workGroupMembers.workGroupId, groupId), isNull(workGroupMembers.deletedAt)))
        .limit(1)
      if (left.length === 0) {
        await tx.update(workGroups).set({ deletedAt: now }).where(eq(workGroups.id, groupId))
      }
    })
  }

  async rename(groupId: string, name: string): Promise<void> {
    await this.db.update(workGroups).set({ name }).where(eq(workGroups.id, groupId))
  }

  /** Grupo mais recente do aluno nesta disciplina, fora da aula atual. */
  async lastGroupOfStudent(studentId: string, disciplineId: string, excludeSessionId: string | null) {
    const [row] = await this.db
      .select({ groupId: workGroupMembers.workGroupId, sessionDate: classSessions.sessionDate })
      .from(workGroupMembers)
      .innerJoin(workGroups, and(eq(workGroups.id, workGroupMembers.workGroupId), isNull(workGroups.deletedAt)))
      .innerJoin(classSessions, eq(classSessions.id, workGroupMembers.sessionId))
      .innerJoin(scheduleSlots, eq(scheduleSlots.id, classSessions.slotId))
      .where(
        and(
          eq(workGroupMembers.studentId, studentId),
          isNull(workGroupMembers.deletedAt),
          eq(scheduleSlots.disciplineId, disciplineId),
          excludeSessionId ? ne(workGroupMembers.sessionId, excludeSessionId) : undefined,
        ),
      )
      .orderBy(desc(classSessions.sessionDate), desc(workGroupMembers.createdAt))
      .limit(1)
    return row ?? null
  }

  sessionIdsOfGroups(groupIds: string[]) {
    if (groupIds.length === 0) {
      return Promise.resolve([])
    }
    return this.db.select({ id: workGroups.id, sessionId: workGroups.sessionId }).from(workGroups).where(inArray(workGroups.id, groupIds))
  }
}
