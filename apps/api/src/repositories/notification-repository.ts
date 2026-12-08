import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, like, lte, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { announcements, classGroups, events, notifications, studentGroups, taskCompletions, tasks, users } from '../db/schema'

export type NewNotification = typeof notifications.$inferInsert

export interface Recipient {
  id: string
  email: string
  notifyEmail: boolean
}

const MAX_EMAIL_ATTEMPTS = 3

export class DefaultNotificationRepository {
  constructor(private readonly db: Db) {}

  /** Alunos com conta que pertencem ao grupo (ou todos, se grupo nulo/período). */
  async audience(groupId: string | null): Promise<Recipient[]> {
    const columns = { id: users.id, email: users.email, notifyEmail: users.notifyEmail }
    const isPeriod = groupId
      ? (await this.db.select({ kind: classGroups.kind }).from(classGroups).where(eq(classGroups.id, groupId)))[0]?.kind === 'periodo'
      : true
    if (!groupId || isPeriod) {
      return this.db
        .select(columns)
        .from(users)
        .where(and(isNull(users.deletedAt), isNotNull(users.studentId)))
    }
    return this.db
      .selectDistinct(columns)
      .from(users)
      .innerJoin(studentGroups, and(eq(studentGroups.studentId, users.studentId), isNull(studentGroups.deletedAt)))
      .where(and(isNull(users.deletedAt), eq(studentGroups.groupId, groupId)))
  }

  /** Admin, líder e vice: recebem os avisos de todas as turmas. */
  leadership(): Promise<Recipient[]> {
    return this.db
      .select({ id: users.id, email: users.email, notifyEmail: users.notifyEmail })
      .from(users)
      .where(and(isNull(users.deletedAt), inArray(users.role, ['admin', 'lider', 'vice_lider'])))
  }

  usersByStudentIds(studentIds: string[]): Promise<Recipient[]> {
    if (studentIds.length === 0) return Promise.resolve([])
    return this.db
      .select({ id: users.id, email: users.email, notifyEmail: users.notifyEmail })
      .from(users)
      .where(and(isNull(users.deletedAt), inArray(users.studentId, studentIds)))
  }

  /** Insere em lote; lembrete repetido (mesma chave) é ignorado em silêncio. */
  async insertMany(rows: NewNotification[]): Promise<string[]> {
    if (rows.length === 0) return []
    const inserted = await this.db.insert(notifications).values(rows).onConflictDoNothing().returning({ userId: notifications.userId })
    return inserted.map((r) => r.userId)
  }

  async list(userId: string, offset: number, limit: number) {
    const where = and(eq(notifications.userId, userId), isNull(notifications.deletedAt))
    const [items, [count]] = await Promise.all([
      this.db
        .select({
          id: notifications.id,
          kind: notifications.kind,
          title: notifications.title,
          body: notifications.body,
          link: notifications.link,
          readAt: notifications.readAt,
          createdAt: notifications.createdAt,
        })
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: sql<number>`count(*)::int` }).from(notifications).where(where),
    ])
    return { items, total: count?.total ?? 0 }
  }

  async unreadCount(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt), isNull(notifications.deletedAt)))
    return row?.n ?? 0
  }

  async markRead(userId: string, ids: string[] | null): Promise<void> {
    await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, userId),
          isNull(notifications.readAt),
          isNull(notifications.deletedAt),
          ids ? inArray(notifications.id, ids.length ? ids : ['00000000-0000-0000-0000-000000000000']) : undefined,
        ),
      )
  }

  pendingEmails(limit: number) {
    return this.db
      .select({ id: notifications.id, title: notifications.title, body: notifications.body, link: notifications.link, attempts: notifications.emailAttempts, email: users.email })
      .from(notifications)
      .innerJoin(users, eq(users.id, notifications.userId))
      .where(and(eq(notifications.emailStatus, 'pending'), isNull(notifications.deletedAt)))
      .orderBy(asc(notifications.createdAt))
      .limit(limit)
  }

  async markEmailSent(id: string): Promise<void> {
    await this.db.update(notifications).set({ emailStatus: 'sent', emailSentAt: new Date() }).where(eq(notifications.id, id))
  }

  async markEmailFailed(id: string, attempts: number): Promise<void> {
    await this.db
      .update(notifications)
      .set({ emailAttempts: attempts, emailStatus: attempts >= MAX_EMAIL_ATTEMPTS ? 'failed' : 'pending' })
      .where(eq(notifications.id, id))
  }

  /**
   * Renomeia as chaves de lembrete já usadas por um item (prefixo sem curingas: "reminder:<ref>:<uuid>:").
   * Os avisos antigos continuam na lista; a chave original fica livre para a nova data.
   */
  async retireDedupeKeys(prefix: string, suffix: string): Promise<void> {
    await this.db
      .update(notifications)
      .set({ dedupeKey: sql`${notifications.dedupeKey} || ${suffix}` })
      .where(and(isNull(notifications.deletedAt), like(notifications.dedupeKey, `${prefix}%`)))
  }

  async setNotifyEmail(userId: string, enabled: boolean): Promise<void> {
    await this.db.update(users).set({ notifyEmail: enabled }).where(eq(users.id, userId))
  }

  async insertAnnouncement(values: typeof announcements.$inferInsert): Promise<string> {
    const [row] = await this.db.insert(announcements).values(values).returning({ id: announcements.id })
    if (!row) throw new Error('insert announcements não retornou linha')
    return row.id
  }

  /** Provas/trabalhos da turma nas próximas 72 h. */
  upcomingExams(now: Date, until: Date) {
    return this.db
      .select({ id: events.id, type: events.type, title: events.title, startsAt: events.startsAt, groupId: events.groupId })
      .from(events)
      .where(
        and(
          isNull(events.deletedAt),
          eq(events.visibility, 'turma'),
          inArray(events.type, ['prova', 'trabalho']),
          gt(events.startsAt, now),
          lte(events.startsAt, until),
        ),
      )
  }

  /** Tarefas com prazo nas próximas 24 h. */
  upcomingTasks(now: Date, until: Date) {
    return this.db
      .select({ id: tasks.id, title: tasks.title, dueAt: tasks.dueAt, groupId: tasks.groupId })
      .from(tasks)
      .where(and(isNull(tasks.deletedAt), gt(tasks.dueAt, now), lte(tasks.dueAt, until)))
  }

  async usersWhoCompleted(taskId: string): Promise<Set<string>> {
    const rows = await this.db
      .select({ userId: taskCompletions.userId })
      .from(taskCompletions)
      .where(and(eq(taskCompletions.taskId, taskId), isNull(taskCompletions.deletedAt)))
    return new Set(rows.map((r) => r.userId))
  }
}
