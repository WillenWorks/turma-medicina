import { and, desc, eq, inArray, isNull, or, sql, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classGroups, disciplines, taskCompletions, tasks } from '../db/schema'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

export type NewTask = typeof tasks.$inferInsert
export type TaskFilter = 'pendentes' | 'concluidas' | 'todas'

export interface TaskQuery {
  userId: string
  /** null = sem filtro de turma */
  scope: string[] | null
  filter: TaskFilter
  disciplineId?: string | null
  occurrence?: { slotId: string; date: string }
  offset: number
  limit: number
}

export class DefaultTaskRepository {
  constructor(private readonly db: Db) {}

  async list(q: TaskQuery) {
    const doneExpr = sql<boolean>`exists (select 1 from task_completions tc where tc.task_id = ${tasks.id} and tc.user_id = ${q.userId} and tc.deleted_at is null)`
    const conditions: (SQL | undefined)[] = [
      isNull(tasks.deletedAt),
      q.scope ? or(isNull(tasks.groupId), inArray(tasks.groupId, q.scope.length ? q.scope : [NO_MATCH])) : undefined,
      q.disciplineId ? eq(tasks.disciplineId, q.disciplineId) : undefined,
      q.occurrence ? and(eq(tasks.slotId, q.occurrence.slotId), eq(tasks.sessionDate, q.occurrence.date)) : undefined,
      q.filter === 'pendentes' ? sql`not ${doneExpr}` : q.filter === 'concluidas' ? doneExpr : undefined,
    ]
    const where = and(...conditions)

    const [rows, [count]] = await Promise.all([
      this.db
        .select({
          id: tasks.id,
          title: tasks.title,
          description: tasks.description,
          dueAt: tasks.dueAt,
          disciplineId: tasks.disciplineId,
          disciplineShortName: disciplines.shortName,
          color: disciplines.color,
          groupId: tasks.groupId,
          groupCode: classGroups.code,
          slotId: tasks.slotId,
          sessionDate: tasks.sessionDate,
          done: doneExpr,
          commentCount: sql<number>`(select count(*)::int from comments c where c.target_type = 'task' and c.target_id = ${tasks.id}::text and c.deleted_at is null)`,
          completedCount: sql<number>`(select count(*)::int from task_completions tc where tc.task_id = ${tasks.id} and tc.deleted_at is null)`,
        })
        .from(tasks)
        .leftJoin(disciplines, eq(disciplines.id, tasks.disciplineId))
        .leftJoin(classGroups, eq(classGroups.id, tasks.groupId))
        .where(where)
        .orderBy(sql`${tasks.dueAt} asc nulls last`, desc(tasks.createdAt))
        .limit(q.limit)
        .offset(q.offset),
      this.db.select({ total: sql<number>`count(*)::int` }).from(tasks).where(where),
    ])
    return { rows, total: count?.total ?? 0 }
  }

  async byId(id: string) {
    const [row] = await this.db.select().from(tasks).where(and(eq(tasks.id, id), isNull(tasks.deletedAt)))
    return row ?? null
  }

  async insert(values: NewTask): Promise<string> {
    const [row] = await this.db.insert(tasks).values(values).returning({ id: tasks.id })
    if (!row) {
      throw new Error('insert tasks não retornou linha')
    }
    return row.id
  }

  async update(id: string, values: Partial<NewTask>): Promise<void> {
    await this.db.update(tasks).set(values).where(eq(tasks.id, id))
  }

  /** Inclui apagadas: o desfazer precisa enxergar a tarefa depois de apagada. */
  async byIdAny(id: string) {
    const [row] = await this.db.select().from(tasks).where(eq(tasks.id, id))
    return row ?? null
  }

  async restore(id: string): Promise<void> {
    await this.db.update(tasks).set({ deletedAt: null }).where(eq(tasks.id, id))
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(tasks).set({ deletedAt: new Date() }).where(eq(tasks.id, id))
  }

  async setDone(taskId: string, userId: string, done: boolean): Promise<void> {
    if (done) {
      await this.db.execute(sql`
        INSERT INTO task_completions (task_id, user_id) VALUES (${taskId}, ${userId})
        ON CONFLICT (task_id, user_id) WHERE deleted_at IS NULL DO NOTHING`)
      return
    }
    await this.db
      .update(taskCompletions)
      .set({ deletedAt: new Date() })
      .where(and(eq(taskCompletions.taskId, taskId), eq(taskCompletions.userId, userId), isNull(taskCompletions.deletedAt)))
  }
}
