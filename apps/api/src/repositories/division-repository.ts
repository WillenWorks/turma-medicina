import { and, asc, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, studentGroups, students } from '../db/schema'

const DIVISION_SORT_BASE = 100

/** Divisões (spec 0018): turmas `divisao` montadas pela liderança, ex.: inglês por nível. */
export class DefaultDivisionRepository {
  constructor(private readonly db: Db) {}

  list(termId: string) {
    return this.db
      .select({ id: classGroups.id, code: classGroups.code, name: classGroups.name, disciplineId: classGroups.disciplineId })
      .from(classGroups)
      .where(and(eq(classGroups.termId, termId), eq(classGroups.kind, 'divisao'), isNull(classGroups.deletedAt)))
      .orderBy(asc(classGroups.sortOrder), asc(classGroups.name))
  }

  members(groupIds: string[]) {
    if (groupIds.length === 0) return Promise.resolve([])
    return this.db
      .select({ groupId: studentGroups.groupId, studentId: students.id, nome: students.nome })
      .from(studentGroups)
      .innerJoin(students, and(eq(students.id, studentGroups.studentId), isNull(students.deletedAt)))
      .where(and(inArray(studentGroups.groupId, groupIds), isNull(studentGroups.deletedAt)))
      .orderBy(asc(students.nome))
  }

  async byId(id: string) {
    const [row] = await this.db
      .select({ id: classGroups.id, termId: classGroups.termId })
      .from(classGroups)
      .where(and(eq(classGroups.id, id), eq(classGroups.kind, 'divisao'), isNull(classGroups.deletedAt)))
    return row ?? null
  }

  /** Divisão fica abaixo do período, para valer como público de aulas e avisos. */
  async create(input: { termId: string; parentId: string | null; code: string; name: string; disciplineId: string | null; studentIds: string[] }): Promise<string> {
    return this.db.transaction(async (tx) => {
      const existing = await tx.select({ id: classGroups.id }).from(classGroups).where(and(eq(classGroups.termId, input.termId), eq(classGroups.kind, 'divisao')))
      const [group] = await tx
        .insert(classGroups)
        .values({
          termId: input.termId,
          parentId: input.parentId,
          code: input.code,
          name: input.name,
          kind: 'divisao',
          disciplineId: input.disciplineId,
          sortOrder: DIVISION_SORT_BASE + existing.length,
        })
        .returning({ id: classGroups.id })
      if (!group) throw new Error('insert class_groups não retornou linha')
      if (input.studentIds.length) await tx.insert(studentGroups).values(input.studentIds.map((studentId) => ({ studentId, groupId: group.id })))
      return group.id
    })
  }

  async update(id: string, input: { code: string; name: string; disciplineId: string | null; studentIds: string[] }): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(classGroups).set({ code: input.code, name: input.name, disciplineId: input.disciplineId }).where(eq(classGroups.id, id))
      const keep = input.studentIds
      await tx
        .update(studentGroups)
        .set({ deletedAt: new Date() })
        .where(and(eq(studentGroups.groupId, id), isNull(studentGroups.deletedAt), ...(keep.length ? [notInArray(studentGroups.studentId, keep)] : [])))
      const current = await tx
        .select({ studentId: studentGroups.studentId })
        .from(studentGroups)
        .where(and(eq(studentGroups.groupId, id), isNull(studentGroups.deletedAt)))
      const have = new Set(current.map((c) => c.studentId))
      const add = keep.filter((s) => !have.has(s))
      if (add.length) await tx.insert(studentGroups).values(add.map((studentId) => ({ studentId, groupId: id })))
    })
  }

  /** Algum grupo do período (de qualquer tipo) já usa este código? */
  async codeTaken(termId: string, code: string, exceptId: string | null): Promise<boolean> {
    const rows = await this.db
      .select({ id: classGroups.id })
      .from(classGroups)
      .where(and(eq(classGroups.termId, termId), isNull(classGroups.deletedAt), sql`lower(${classGroups.code}) = lower(${code})`))
    return rows.some((r) => r.id !== exceptId)
  }

  async delete(id: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const now = new Date()
      await tx.update(studentGroups).set({ deletedAt: now }).where(and(eq(studentGroups.groupId, id), isNull(studentGroups.deletedAt)))
      await tx.update(classGroups).set({ deletedAt: now }).where(eq(classGroups.id, id))
    })
  }
}
