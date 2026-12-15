import { STUDENT_STATUS_ACTIVE } from '@turma/shared'
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, disciplineProfessors, disciplines, studentGroups, students, terms } from '../db/schema'

export interface AdvancePlan {
  fromTermId: string
  label: string
  periodNumber: number
  startsOn: string
  previousEndsOn: string
  rootCode: string
  copyDisciplines: boolean
}

export interface AdvanceSummary {
  termId: string
  groups: number
  students: number
  disciplines: number
}

/** Passagem de período (spec 0028). Roda no contexto da turma da requisição (RLS). */
export class DefaultTermRepository {
  constructor(private readonly db: Db) {}

  /** O que vai para o período novo: grupos, alunos ativos com grupo e disciplinas do período atual. */
  async counts(termId: string): Promise<{ groups: number; students: number; disciplines: number }> {
    const [g] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(classGroups)
      .where(and(eq(classGroups.termId, termId), isNull(classGroups.deletedAt)))
    const [s] = await this.db
      .select({ n: sql<number>`count(DISTINCT ${students.id})::int` })
      .from(studentGroups)
      .innerJoin(students, and(eq(students.id, studentGroups.studentId), isNull(students.deletedAt), eq(students.situacao, STUDENT_STATUS_ACTIVE)))
      .innerJoin(classGroups, and(eq(classGroups.id, studentGroups.groupId), eq(classGroups.termId, termId), isNull(classGroups.deletedAt)))
      .where(isNull(studentGroups.deletedAt))
    const [d] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(disciplines)
      .where(and(eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
    return { groups: g?.n ?? 0, students: s?.n ?? 0, disciplines: d?.n ?? 0 }
  }

  /**
   * Numa transação: cria o período novo (atual), copia a árvore de turmas/subturmas e quem está nelas (só alunos
   * cursando), e, se pedido, as disciplinas com os professores (sem horários). O período anterior fica guardado.
   */
  async advance(plan: AdvancePlan): Promise<AdvanceSummary> {
    return this.db.transaction(async (tx) => {
      const closed = await tx
        .update(terms)
        .set({ isCurrent: false, endsOn: sql`COALESCE(${terms.endsOn}, ${plan.previousEndsOn}::date)`, updatedAt: new Date() })
        .where(and(eq(terms.id, plan.fromTermId), eq(terms.isCurrent, true), isNull(terms.deletedAt)))
        .returning({ id: terms.id })
      if (closed.length === 0) throw new Error('período atual mudou')
      const [term] = await tx
        .insert(terms)
        .values({ label: plan.label, periodNumber: plan.periodNumber, startsOn: plan.startsOn, isCurrent: true })
        .returning({ id: terms.id })
      if (!term) throw new Error('período não criado')

      // Disciplinas primeiro: divisões (ex.: Inglês — Avançado) apontam para elas.
      const disciplineIds = new Map<string, string>()
      if (plan.copyDisciplines) {
        const old = await tx
          .select()
          .from(disciplines)
          .where(and(eq(disciplines.termId, plan.fromTermId), isNull(disciplines.deletedAt)))
        for (const d of old) {
          const [row] = await tx
            .insert(disciplines)
            .values({ termId: term.id, code: d.code, name: d.name, shortName: d.shortName, color: d.color })
            .returning({ id: disciplines.id })
          disciplineIds.set(d.id, row!.id)
        }
      }

      const groups = await tx
        .select()
        .from(classGroups)
        .where(and(eq(classGroups.termId, plan.fromTermId), isNull(classGroups.deletedAt)))
        .orderBy(asc(classGroups.sortOrder))
      const groupIds = new Map<string, string>()
      // Pais antes dos filhos (a árvore tem poucos níveis; repete até inserir todos).
      let pending = groups.filter((g) => !(g.disciplineId && !disciplineIds.has(g.disciplineId)))
      while (pending.length) {
        const ready = pending.filter((g) => !g.parentId || groupIds.has(g.parentId) || !groups.some((p) => p.id === g.parentId))
        if (ready.length === 0) break
        for (const g of ready) {
          const [row] = await tx
            .insert(classGroups)
            .values({
              termId: term.id,
              parentId: g.parentId ? (groupIds.get(g.parentId) ?? null) : null,
              code: g.kind === 'periodo' && !g.parentId ? plan.rootCode : g.code,
              externalCode: g.externalCode,
              name: g.name,
              kind: g.kind,
              sortOrder: g.sortOrder,
              disciplineId: g.disciplineId ? (disciplineIds.get(g.disciplineId) ?? null) : null,
            })
            .returning({ id: classGroups.id })
          groupIds.set(g.id, row!.id)
        }
        pending = pending.filter((g) => !groupIds.has(g.id))
      }

      let studentCount = 0
      if (groupIds.size) {
        const members = await tx
          .select({ studentId: studentGroups.studentId, groupId: studentGroups.groupId })
          .from(studentGroups)
          .innerJoin(students, and(eq(students.id, studentGroups.studentId), isNull(students.deletedAt), eq(students.situacao, STUDENT_STATUS_ACTIVE)))
          .where(and(inArray(studentGroups.groupId, [...groupIds.keys()]), isNull(studentGroups.deletedAt)))
        const rows = members.map((m) => ({ studentId: m.studentId, groupId: groupIds.get(m.groupId)! }))
        if (rows.length) await tx.insert(studentGroups).values(rows)
        studentCount = new Set(rows.map((r) => r.studentId)).size
      }

      if (disciplineIds.size) {
        const links = await tx
          .select()
          .from(disciplineProfessors)
          .where(and(inArray(disciplineProfessors.disciplineId, [...disciplineIds.keys()]), isNull(disciplineProfessors.deletedAt)))
        const rows = links
          .filter((l) => !l.groupId || groupIds.has(l.groupId))
          .map((l) => ({
            disciplineId: disciplineIds.get(l.disciplineId)!,
            professorId: l.professorId,
            groupId: l.groupId ? groupIds.get(l.groupId)! : null,
            updatedBy: l.updatedBy,
          }))
        if (rows.length) await tx.insert(disciplineProfessors).values(rows)
      }

      return { termId: term.id, groups: groupIds.size, students: studentCount, disciplines: disciplineIds.size }
    })
  }
}
