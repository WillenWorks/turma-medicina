import { and, desc, eq, gte, inArray, isNull, like, or, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, cohortRequests, cohorts, organizations, terms } from '../db/schema'
import type { GroupNode } from '../lib/cohort-request-rules'

export interface CohortRequestRow {
  id: string
  email: string
  name: string
  institution: string
  course: string
  cohortName: string
  slug: string
  termLabel: string
  termStartsOn: string
  groups: string[]
  status: string
  codeHash: string | null
  codeExpiresAt: Date | null
  codeAttempts: number
  verifiedAt: Date | null
  decidedBy: string | null
  decidedAt: Date | null
  rejectReason: string | null
  cohortId: string | null
  createdAt: Date
}

export interface NewCohortRequest {
  id: string
  email: string
  name: string
  institution: string
  course: string
  cohortName: string
  slug: string
  termLabel: string
  termStartsOn: string
  groups: string[]
  codeHash: string
  codeExpiresAt: Date
}

/** O que a aprovação cria (spec 0023): organização, turma, período atual e subturmas. */
export interface CohortBlueprint {
  organizationName: string
  slug: string
  cohortName: string
  course: string
  emailDomain: string
  settings: Record<string, unknown>
  termLabel: string
  periodNumber: number
  termStartsOn: string
  groups: Array<GroupNode & { name: string }>
}

const COLUMNS = {
  id: cohortRequests.id,
  email: cohortRequests.email,
  name: cohortRequests.name,
  institution: cohortRequests.institution,
  course: cohortRequests.course,
  cohortName: cohortRequests.cohortName,
  slug: cohortRequests.slug,
  termLabel: cohortRequests.termLabel,
  termStartsOn: cohortRequests.termStartsOn,
  groups: cohortRequests.groups,
  status: cohortRequests.status,
  codeHash: cohortRequests.codeHash,
  codeExpiresAt: cohortRequests.codeExpiresAt,
  codeAttempts: cohortRequests.codeAttempts,
  verifiedAt: cohortRequests.verifiedAt,
  decidedBy: cohortRequests.decidedBy,
  decidedAt: cohortRequests.decidedAt,
  rejectReason: cohortRequests.rejectReason,
  cohortId: cohortRequests.cohortId,
  createdAt: cohortRequests.createdAt,
}

export interface CohortRequestRepository {
  takenSlugs(base: string): Promise<Set<string>>
  countSince(email: string, since: Date): Promise<number>
  hasPending(email: string): Promise<boolean>
  insert(row: NewCohortRequest): Promise<void>
  byId(id: string): Promise<CohortRequestRow | null>
  incrementAttempts(id: string): Promise<void>
  markPending(id: string, now: Date): Promise<void>
  listForReview(limit: number): Promise<CohortRequestRow[]>
  reject(id: string, by: string, reason: string, now: Date): Promise<void>
  approve(id: string, by: string, now: Date, blueprint: CohortBlueprint): Promise<string>
}

export class DefaultCohortRequestRepository implements CohortRequestRepository {
  constructor(private readonly db: Db) {}

  /** Slugs em uso (turmas) ou reservados por pedido na fila, com o mesmo começo. */
  async takenSlugs(base: string): Promise<Set<string>> {
    const prefix = `${base.replace(/[%_]/g, '')}%`
    const fromCohorts = await this.db.select({ slug: cohorts.slug }).from(cohorts).where(and(like(cohorts.slug, prefix), isNull(cohorts.deletedAt)))
    const fromRequests = await this.db
      .select({ slug: cohortRequests.slug })
      .from(cohortRequests)
      .where(and(like(cohortRequests.slug, prefix), eq(cohortRequests.status, 'pending'), isNull(cohortRequests.deletedAt)))
    return new Set([...fromCohorts, ...fromRequests].map((r) => r.slug))
  }

  async countSince(email: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(cohortRequests)
      .where(and(eq(cohortRequests.email, email), gte(cohortRequests.createdAt, since), isNull(cohortRequests.deletedAt)))
    return row?.n ?? 0
  }

  async hasPending(email: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: cohortRequests.id })
      .from(cohortRequests)
      .where(and(eq(cohortRequests.email, email), eq(cohortRequests.status, 'pending'), isNull(cohortRequests.deletedAt)))
      .limit(1)
    return Boolean(row)
  }

  async insert(row: NewCohortRequest): Promise<void> {
    await this.db.insert(cohortRequests).values(row)
  }

  async byId(id: string): Promise<CohortRequestRow | null> {
    const [r] = await this.db.select(COLUMNS).from(cohortRequests).where(and(eq(cohortRequests.id, id), isNull(cohortRequests.deletedAt)))
    return r ?? null
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.db.update(cohortRequests).set({ codeAttempts: sql`${cohortRequests.codeAttempts} + 1` }).where(eq(cohortRequests.id, id))
  }

  async markPending(id: string, now: Date): Promise<void> {
    await this.db
      .update(cohortRequests)
      .set({ status: 'pending', verifiedAt: now, codeHash: null, codeExpiresAt: null, updatedAt: now })
      .where(and(eq(cohortRequests.id, id), eq(cohortRequests.status, 'unverified')))
  }

  /** Fila (pendentes primeiro) e as últimas decisões. Pedidos sem e-mail confirmado não aparecem. */
  async listForReview(limit: number): Promise<CohortRequestRow[]> {
    return this.db
      .select(COLUMNS)
      .from(cohortRequests)
      .where(and(or(eq(cohortRequests.status, 'pending'), inArray(cohortRequests.status, ['approved', 'rejected'])), isNull(cohortRequests.deletedAt)))
      .orderBy(sql`(${cohortRequests.status} = 'pending') DESC`, desc(cohortRequests.createdAt))
      .limit(limit)
  }

  async reject(id: string, by: string, reason: string, now: Date): Promise<void> {
    await this.db
      .update(cohortRequests)
      .set({ status: 'rejected', decidedBy: by, decidedAt: now, rejectReason: reason, updatedAt: now })
      .where(and(eq(cohortRequests.id, id), eq(cohortRequests.status, 'pending')))
  }

  /** Numa transação: cria tudo e marca o pedido. Os dados da turma nova entram com o contexto dela (RLS). */
  async approve(id: string, by: string, now: Date, b: CohortBlueprint): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [org] = await tx
        .insert(organizations)
        .values({ name: b.organizationName, slug: b.slug, kind: 'turma', status: 'pilot' })
        .returning({ id: organizations.id })
      if (!org) throw new Error('organização não criada')
      const [cohort] = await tx
        .insert(cohorts)
        .values({ organizationId: org.id, name: b.cohortName, slug: b.slug, course: b.course, emailDomain: b.emailDomain, status: 'pilot', settings: b.settings })
        .returning({ id: cohorts.id })
      if (!cohort) throw new Error('turma não criada')
      await tx.execute(sql`SELECT set_config('app.cohort_id', ${cohort.id}, true)`)
      const [term] = await tx
        .insert(terms)
        .values({ cohortId: cohort.id, label: b.termLabel, periodNumber: b.periodNumber, startsOn: b.termStartsOn, isCurrent: true })
        .returning({ id: terms.id })
      if (!term) throw new Error('período não criado')
      const [root] = await tx
        .insert(classGroups)
        .values({ cohortId: cohort.id, termId: term.id, parentId: null, code: 'P1', name: b.cohortName, kind: 'periodo', sortOrder: 0 })
        .returning({ id: classGroups.id })
      if (!root) throw new Error('turma raiz não criada')
      const ids = new Map<string, string>()
      for (const g of b.groups) {
        const [row] = await tx
          .insert(classGroups)
          .values({
            cohortId: cohort.id,
            termId: term.id,
            parentId: g.parent ? (ids.get(g.parent) ?? root.id) : root.id,
            code: g.code,
            name: g.name,
            kind: g.kind,
            sortOrder: (g.sortOrder + 1) * 10,
          })
          .returning({ id: classGroups.id })
        if (!row) throw new Error(`subturma ${g.code} não criada`)
        ids.set(g.code, row.id)
      }
      const updated = await tx
        .update(cohortRequests)
        .set({ status: 'approved', decidedBy: by, decidedAt: now, cohortId: cohort.id, updatedAt: now })
        .where(and(eq(cohortRequests.id, id), eq(cohortRequests.status, 'pending')))
        .returning({ id: cohortRequests.id })
      if (updated.length === 0) throw new Error('pedido não está na fila')
      return cohort.id
    })
  }
}
