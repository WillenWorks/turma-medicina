import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import { STUDENT_STATUS_ACTIVE } from '@turma/shared'
import type { Db } from '../db/client'
import { classGroups, disciplineProfessors, disciplines, professors, studentGroups, students, terms, users } from '../db/schema'

export class DefaultCatalogRepository {
  constructor(private readonly db: Db) {}

  async currentTerm() {
    const [t] = await this.db
      .select()
      .from(terms)
      .where(and(eq(terms.isCurrent, true), isNull(terms.deletedAt)))
    return t ?? null
  }

  groups(termId: string) {
    return this.db
      .select({ id: classGroups.id, parentId: classGroups.parentId, code: classGroups.code, name: classGroups.name, kind: classGroups.kind })
      .from(classGroups)
      .where(and(eq(classGroups.termId, termId), isNull(classGroups.deletedAt)))
      .orderBy(asc(classGroups.sortOrder))
  }

  groupMembers(groupIds: string[]) {
    if (groupIds.length === 0) {
      return Promise.resolve([])
    }
    return this.db
      .select({ groupId: studentGroups.groupId, nome: students.nome, userRole: users.role, grantedRole: students.grantedRole })
      .from(studentGroups)
      .innerJoin(students, eq(students.id, studentGroups.studentId))
      .leftJoin(users, and(eq(users.id, students.linkedUserId), isNull(users.deletedAt)))
      .where(and(inArray(studentGroups.groupId, groupIds), isNull(studentGroups.deletedAt), isNull(students.deletedAt)))
      .orderBy(asc(students.nome))
  }

  groupIdsOfStudent(studentId: string) {
    return this.db
      .select({ id: studentGroups.groupId })
      .from(studentGroups)
      .where(and(eq(studentGroups.studentId, studentId), isNull(studentGroups.deletedAt)))
  }

  disciplines(termId: string) {
    return this.db
      .select({ id: disciplines.id, code: disciplines.code, name: disciplines.name, shortName: disciplines.shortName, color: disciplines.color })
      .from(disciplines)
      .where(and(eq(disciplines.termId, termId), isNull(disciplines.deletedAt)))
      .orderBy(asc(disciplines.name))
  }

  disciplineProfessors(disciplineIds: string[]) {
    if (disciplineIds.length === 0) {
      return Promise.resolve([])
    }
    return this.db
      .select({ disciplineId: disciplineProfessors.disciplineId, name: professors.name, groupCode: classGroups.code })
      .from(disciplineProfessors)
      .innerJoin(professors, eq(professors.id, disciplineProfessors.professorId))
      .leftJoin(classGroups, eq(classGroups.id, disciplineProfessors.groupId))
      .where(and(inArray(disciplineProfessors.disciplineId, disciplineIds), isNull(disciplineProfessors.deletedAt)))
      .orderBy(asc(classGroups.code), asc(professors.name))
  }

  async disciplineExists(id: string) {
    const r = await this.db.select({ id: disciplines.id }).from(disciplines).where(and(eq(disciplines.id, id), isNull(disciplines.deletedAt)))
    return r.length > 0
  }

  /** Nomes para mostrar (histórico de alterações); inclui apagados, para o histórico antigo continuar legível. */
  async names(ref: { disciplineId: string | null; groupId: string | null }) {
    const [d] = ref.disciplineId ? await this.db.select({ name: disciplines.shortName }).from(disciplines).where(eq(disciplines.id, ref.disciplineId)) : []
    const [g] = ref.groupId ? await this.db.select({ name: classGroups.name }).from(classGroups).where(eq(classGroups.id, ref.groupId)) : []
    return { discipline: d?.name ?? null, group: g?.name ?? null }
  }

  async groupExists(id: string) {
    const r = await this.db.select({ id: classGroups.id }).from(classGroups).where(and(eq(classGroups.id, id), isNull(classGroups.deletedAt)))
    return r.length > 0
  }

  /** Alunos cursando com suas turmas/subturmas — base para saber quem participa de cada aula. */
  activeStudentsWithGroups(termId: string) {
    return this.db
      .select({ id: students.id, nome: students.nome, groupId: classGroups.id, groupCode: classGroups.code, groupKind: classGroups.kind })
      .from(students)
      .leftJoin(studentGroups, and(eq(studentGroups.studentId, students.id), isNull(studentGroups.deletedAt)))
      .leftJoin(classGroups, and(eq(classGroups.id, studentGroups.groupId), eq(classGroups.termId, termId), isNull(classGroups.deletedAt)))
      .where(and(eq(students.situacao, STUDENT_STATUS_ACTIVE), isNull(students.deletedAt)))
      .orderBy(asc(students.nome))
  }

  async disciplineDetail(id: string) {
    const [d] = await this.db
      .select({ id: disciplines.id, code: disciplines.code, name: disciplines.name, shortName: disciplines.shortName, color: disciplines.color })
      .from(disciplines)
      .where(and(eq(disciplines.id, id), isNull(disciplines.deletedAt)))
    if (!d) {
      return null
    }
    const profs = await this.disciplineProfessors([id])
    return { ...d, professors: profs.map((p) => ({ name: p.name, groupCode: p.groupCode })) }
  }

  professors() {
    return this.db.select({ id: professors.id, name: professors.name }).from(professors).where(isNull(professors.deletedAt)).orderBy(asc(professors.name))
  }

  async professorExists(id: string) {
    const r = await this.db.select({ id: professors.id }).from(professors).where(and(eq(professors.id, id), isNull(professors.deletedAt)))
    return r.length > 0
  }
}
