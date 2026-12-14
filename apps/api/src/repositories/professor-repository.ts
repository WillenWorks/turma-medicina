import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, disciplineProfessors, disciplines, professors } from '../db/schema'
import type { LinkKey } from '../lib/professor-rules'

export interface ProfessorFields {
  name: string
  title: string
  emails: string[]
  whatsapp: string | null
}

/** Cadastro de professores e vínculos com disciplinas (spec 0021). */
export class DefaultProfessorRepository {
  constructor(private readonly db: Db) {}

  list() {
    return this.db
      .select({ id: professors.id, name: professors.name, title: professors.title, emails: professors.emails, whatsapp: professors.whatsapp })
      .from(professors)
      .where(isNull(professors.deletedAt))
      .orderBy(asc(professors.name))
  }

  async byId(id: string) {
    const [row] = await this.db
      .select({ id: professors.id, name: professors.name, title: professors.title, emails: professors.emails, whatsapp: professors.whatsapp })
      .from(professors)
      .where(and(eq(professors.id, id), isNull(professors.deletedAt)))
    return row ?? null
  }

  /** Vínculos com as disciplinas do período, com nome e cor para mostrar. */
  linksOf(professorIds: string[], termId: string) {
    if (professorIds.length === 0) {
      return Promise.resolve([])
    }
    return this.db
      .select({
        id: disciplineProfessors.id,
        professorId: disciplineProfessors.professorId,
        disciplineId: disciplineProfessors.disciplineId,
        disciplineName: disciplines.name,
        shortName: disciplines.shortName,
        color: disciplines.color,
        groupId: disciplineProfessors.groupId,
        groupCode: classGroups.code,
      })
      .from(disciplineProfessors)
      .innerJoin(disciplines, and(eq(disciplines.id, disciplineProfessors.disciplineId), eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
      .leftJoin(classGroups, eq(classGroups.id, disciplineProfessors.groupId))
      .where(and(inArray(disciplineProfessors.professorId, professorIds), isNull(disciplineProfessors.deletedAt)))
      .orderBy(asc(disciplines.name), asc(classGroups.code))
  }

  /** Outro professor (não apagado) com o mesmo nome, ignorando maiúsculas e acentos. */
  async nameTaken(name: string, exceptId?: string) {
    const rows = await this.db
      .select({ id: professors.id })
      .from(professors)
      .where(
        and(
          isNull(professors.deletedAt),
          sql`lower(f_unaccent(${professors.name})) = lower(f_unaccent(${name}))`,
          exceptId ? ne(professors.id, exceptId) : undefined,
        ),
      )
    return rows.length > 0
  }

  async insert(values: ProfessorFields, userId: string): Promise<string> {
    const [row] = await this.db
      .insert(professors)
      .values({ ...values, updatedBy: userId })
      .returning({ id: professors.id })
    if (!row) {
      throw new Error('insert professors não retornou linha')
    }
    return row.id
  }

  async update(id: string, values: ProfessorFields, userId: string): Promise<void> {
    await this.db
      .update(professors)
      .set({ ...values, updatedBy: userId })
      .where(eq(professors.id, id))
  }

  async softDelete(id: string, userId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(professors).set({ deletedAt: new Date(), updatedBy: userId }).where(eq(professors.id, id))
      await tx
        .update(disciplineProfessors)
        .set({ deletedAt: new Date(), updatedBy: userId })
        .where(and(eq(disciplineProfessors.professorId, id), isNull(disciplineProfessors.deletedAt)))
    })
  }

  /** Aplica o resultado de diffLinks numa transação. */
  async applyLinks(professorId: string, add: LinkKey[], removeIds: string[], userId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      if (removeIds.length) {
        await tx.update(disciplineProfessors).set({ deletedAt: new Date(), updatedBy: userId }).where(inArray(disciplineProfessors.id, removeIds))
      }
      if (add.length) {
        await tx.insert(disciplineProfessors).values(add.map((l) => ({ professorId, disciplineId: l.disciplineId, groupId: l.groupId, updatedBy: userId })))
      }
    })
  }

  /** Disciplinas do período e turmas existentes, para validar os vínculos pedidos. */
  async existing(termId: string, disciplineIds: string[], groupIds: string[]) {
    const [ds, gs] = await Promise.all([
      disciplineIds.length
        ? this.db
            .select({ id: disciplines.id })
            .from(disciplines)
            .where(and(inArray(disciplines.id, disciplineIds), eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
        : Promise.resolve([]),
      groupIds.length
        ? this.db
            .select({ id: classGroups.id })
            .from(classGroups)
            .where(and(inArray(classGroups.id, groupIds), eq(classGroups.termId, termId), isNull(classGroups.deletedAt)))
        : Promise.resolve([]),
    ])
    return { disciplineIds: new Set(ds.map((d) => d.id)), groupIds: new Set(gs.map((g) => g.id)) }
  }
}
