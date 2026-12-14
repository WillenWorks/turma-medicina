import { and, asc, desc, eq, inArray, isNull, or, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'
import { disciplines, events, materials, professors, tasks } from '../db/schema'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

/**
 * Todas as palavras (padrões LIKE já escapados) aparecem em algum dos campos, sem acentos nem maiúsculas.
 * Os campos são juntados num texto só para que "citologia ze" ache título "Citologia" + disciplina/descrição "Zé".
 */
function matchesAll(fields: (AnyColumn | SQL)[], patterns: string[]) {
  const haystack = sql`f_unaccent(lower(concat_ws(' ', ${sql.join(fields, sql`, `)})))`
  return and(...patterns.map((p) => sql`${haystack} like f_unaccent(lower(${p}))`))
}

const inScope = (column: AnyColumn, scope: string[] | null) =>
  scope ? or(isNull(column), inArray(column, scope.length ? scope : [NO_MATCH])) : undefined

/** Primeiro o que vem pela frente (mais próximo antes), depois o passado (mais recente antes). */
const upcomingFirst = (column: AnyColumn) => [sql`(${column} is null or ${column} < now())`, sql`case when ${column} >= now() then ${column} end asc`, desc(column)]

export class DefaultSearchRepository {
  constructor(private readonly db: Db) {}

  events(patterns: string[], scope: string[] | null, userId: string, limit: number) {
    return this.db
      .select({
        id: events.id,
        title: events.title,
        type: events.type,
        startsAt: events.startsAt,
        allDay: events.allDay,
        disciplineShortName: disciplines.shortName,
        color: disciplines.color,
      })
      .from(events)
      .leftJoin(disciplines, eq(disciplines.id, events.disciplineId))
      .where(
        and(
          isNull(events.deletedAt),
          or(and(eq(events.visibility, 'turma'), inScope(events.groupId, scope)), and(eq(events.visibility, 'pessoal'), eq(events.ownerUserId, userId))),
          matchesAll([events.title, events.description, disciplines.name, disciplines.shortName], patterns),
        ),
      )
      .orderBy(...upcomingFirst(events.startsAt))
      .limit(limit)
  }

  tasks(patterns: string[], scope: string[] | null, limit: number) {
    return this.db
      .select({ id: tasks.id, title: tasks.title, dueAt: tasks.dueAt, disciplineShortName: disciplines.shortName, color: disciplines.color })
      .from(tasks)
      .leftJoin(disciplines, eq(disciplines.id, tasks.disciplineId))
      .where(
        and(
          isNull(tasks.deletedAt),
          inScope(tasks.groupId, scope),
          matchesAll([tasks.title, tasks.description, disciplines.name, disciplines.shortName], patterns),
        ),
      )
      .orderBy(...upcomingFirst(tasks.dueAt))
      .limit(limit)
  }

  materials(patterns: string[], limit: number) {
    return this.db
      .select({
        id: materials.id,
        title: materials.title,
        url: materials.url,
        kind: materials.kind,
        category: materials.category,
        fileName: materials.fileName,
        disciplineId: materials.disciplineId,
        disciplineShortName: disciplines.shortName,
        createdAt: materials.createdAt,
      })
      .from(materials)
      .leftJoin(disciplines, eq(disciplines.id, materials.disciplineId))
      .where(and(isNull(materials.deletedAt), matchesAll([materials.title, materials.fileName, disciplines.name, disciplines.shortName], patterns)))
      .orderBy(desc(materials.createdAt))
      .limit(limit)
  }

  disciplines(patterns: string[], termId: string, limit: number) {
    return this.db
      .select({ id: disciplines.id, name: disciplines.name, shortName: disciplines.shortName, code: disciplines.code, color: disciplines.color })
      .from(disciplines)
      .where(and(isNull(disciplines.deletedAt), eq(disciplines.termId, termId), matchesAll([disciplines.name, disciplines.shortName, disciplines.code], patterns)))
      .orderBy(asc(disciplines.name))
      .limit(limit)
  }

  /** Professores pelo nome (spec 0021); o resultado leva para a página de professores. */
  professors(patterns: string[], limit: number) {
    return this.db
      .select({ id: professors.id, name: professors.name })
      .from(professors)
      .where(and(isNull(professors.deletedAt), matchesAll([professors.name], patterns)))
      .orderBy(asc(professors.name))
      .limit(limit)
  }
}
