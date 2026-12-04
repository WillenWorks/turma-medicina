import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { classLogs, users } from '../db/schema'

const columns = {
  id: classLogs.id,
  slotId: classLogs.slotId,
  classDate: classLogs.classDate,
  disciplineId: classLogs.disciplineId,
  summary: classLogs.summary,
  updatedByName: users.name,
  updatedAt: sql<Date>`coalesce(${classLogs.updatedAt}, ${classLogs.createdAt})`,
}

export class DefaultClassLogRepository {
  constructor(private readonly db: Db) {}

  private base() {
    return this.db
      .select(columns)
      .from(classLogs)
      .leftJoin(users, eq(users.id, sql`coalesce(${classLogs.updatedBy}, ${classLogs.createdBy})`))
  }

  async byOccurrence(slotId: string, date: string) {
    const [row] = await this.base().where(and(eq(classLogs.slotId, slotId), eq(classLogs.classDate, date), isNull(classLogs.deletedAt)))
    return row ?? null
  }

  byDiscipline(disciplineId: string, limit: number) {
    return this.base()
      .where(and(eq(classLogs.disciplineId, disciplineId), isNull(classLogs.deletedAt)))
      .orderBy(desc(classLogs.classDate))
      .limit(limit)
  }

  /** Um diário por aula: cria ou atualiza o texto. */
  async upsert(input: { slotId: string; date: string; disciplineId: string; groupId: string | null; summary: string; userId: string }) {
    await this.db.execute(sql`
      INSERT INTO class_logs (slot_id, class_date, discipline_id, group_id, summary, created_by, updated_by)
      VALUES (${input.slotId}, ${input.date}, ${input.disciplineId}, ${input.groupId}, ${input.summary}, ${input.userId}, ${input.userId})
      ON CONFLICT (slot_id, class_date) WHERE deleted_at IS NULL AND slot_id IS NOT NULL
      DO UPDATE SET summary = EXCLUDED.summary, updated_by = EXCLUDED.updated_by`)
  }
}
