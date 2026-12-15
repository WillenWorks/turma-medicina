import { and, eq, inArray, isNull, ne } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, disciplineProfessors, disciplines, scheduleSlots, studentGroups, students } from '../db/schema'
import { normalizeName } from '../lib/names'
import type { RosterRow } from '../lib/roster-rules'

export interface DisciplineValues {
  code: string
  name: string
  shortName: string
  color: string
}

/** Montar a turma pelo site (spec 0024). Tudo roda no contexto da turma da requisição (RLS). */
export class DefaultRosterRepository {
  constructor(private readonly db: Db) {}

  async disciplineColors(termId: string): Promise<string[]> {
    const rows = await this.db.select({ color: disciplines.color }).from(disciplines).where(and(eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
    return rows.map((r) => r.color)
  }

  async disciplineCodeTaken(termId: string, code: string, exceptId?: string): Promise<boolean> {
    const conds = [eq(disciplines.termId, termId), eq(disciplines.code, code), isNull(disciplines.deletedAt)]
    if (exceptId) conds.push(ne(disciplines.id, exceptId))
    const [r] = await this.db.select({ id: disciplines.id }).from(disciplines).where(and(...conds)).limit(1)
    return Boolean(r)
  }

  /** Cor atual da disciplina do período (null = não existe). */
  async disciplineInTerm(id: string, termId: string): Promise<string | null> {
    const [r] = await this.db
      .select({ color: disciplines.color })
      .from(disciplines)
      .where(and(eq(disciplines.id, id), eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
    return r?.color ?? null
  }

  async insertDiscipline(termId: string, v: DisciplineValues): Promise<string> {
    const [r] = await this.db.insert(disciplines).values({ termId, ...v }).returning({ id: disciplines.id })
    if (!r) throw new Error('disciplina não criada')
    return r.id
  }

  async updateDiscipline(id: string, v: DisciplineValues): Promise<void> {
    await this.db.update(disciplines).set({ ...v, updatedAt: new Date() }).where(eq(disciplines.id, id))
  }

  /** Some a disciplina, os horários semanais dela e os vínculos com professores. */
  async deleteDiscipline(id: string): Promise<void> {
    const now = new Date()
    await this.db.transaction(async (tx) => {
      await tx.update(disciplines).set({ deletedAt: now }).where(eq(disciplines.id, id))
      await tx.update(scheduleSlots).set({ deletedAt: now }).where(and(eq(scheduleSlots.disciplineId, id), isNull(scheduleSlots.deletedAt)))
      await tx.update(disciplineProfessors).set({ deletedAt: now }).where(and(eq(disciplineProfessors.disciplineId, id), isNull(disciplineProfessors.deletedAt)))
    })
  }

  /** Turmas e subturmas do período (a importação só liga alunos a elas). */
  async importableGroups(termId: string): Promise<Array<{ id: string; code: string; kind: string }>> {
    return this.db
      .select({ id: classGroups.id, code: classGroups.code, kind: classGroups.kind })
      .from(classGroups)
      .where(and(eq(classGroups.termId, termId), isNull(classGroups.deletedAt), inArray(classGroups.kind, ['turma', 'subturma'])))
  }

  async existingCodes(codes: string[]): Promise<Set<string>> {
    if (codes.length === 0) return new Set()
    const rows = await this.db.select({ codigo: students.codigo }).from(students).where(and(inArray(students.codigo, codes), isNull(students.deletedAt)))
    return new Set(rows.map((r) => r.codigo))
  }

  /** Mesma regra do script de terminal: cria ou atualiza pelo código; turma/subturma = a última importação. */
  async applyImport(rows: RosterRow[], groups: Map<string, string>): Promise<{ created: number; updated: number }> {
    return this.db.transaction(async (tx) => {
      let created = 0
      let updated = 0
      const importedGroups = [...groups.values()]
      for (const r of rows) {
        const values = { codigo: r.codigo, nome: r.nome, nomeNormalizado: normalizeName(r.nome), situacao: r.situacao }
        const [existing] = await tx.select({ id: students.id }).from(students).where(and(eq(students.codigo, r.codigo), isNull(students.deletedAt)))
        const studentId = existing
          ? (await tx.update(students).set({ ...values, updatedAt: new Date() }).where(eq(students.id, existing.id)).returning({ id: students.id }))[0]?.id
          : (await tx.insert(students).values(values).returning({ id: students.id }))[0]?.id
        if (!studentId) throw new Error(`aluno ${r.codigo} não salvo`)
        if (existing) updated++
        else created++
        if (importedGroups.length > 0) {
          await tx
            .update(studentGroups)
            .set({ deletedAt: new Date() })
            .where(and(eq(studentGroups.studentId, studentId), isNull(studentGroups.deletedAt), inArray(studentGroups.groupId, importedGroups)))
        }
        for (const code of [r.turma, r.subturma].filter(Boolean)) {
          const gid = groups.get(code)
          if (gid) await tx.insert(studentGroups).values({ studentId, groupId: gid })
        }
      }
      return { created, updated }
    })
  }
}
