import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm'
import type { ReviewStep } from '@turma/shared'
import type { Db } from '../db/client'
import { classLogs, reviewMarks } from '../db/schema'

export class DefaultReviewRepository {
  constructor(private readonly db: Db) {}

  /** Marcas ativas da pessoa para aulas no intervalo (datas inclusive). */
  marks(userId: string, from: string, to: string) {
    return this.db
      .select({ disciplineId: reviewMarks.disciplineId, classDate: reviewMarks.classDate, step: reviewMarks.step })
      .from(reviewMarks)
      .where(and(eq(reviewMarks.userId, userId), gte(reviewMarks.classDate, from), lte(reviewMarks.classDate, to), isNull(reviewMarks.deletedAt)))
  }

  /** Idempotente: marcar duas vezes não duplica (índice único parcial). */
  async mark(input: { userId: string; disciplineId: string; classDate: string; step: ReviewStep }): Promise<void> {
    await this.db.execute(sql`
      INSERT INTO review_marks (user_id, discipline_id, class_date, step)
      VALUES (${input.userId}, ${input.disciplineId}, ${input.classDate}, ${input.step})
      ON CONFLICT (user_id, discipline_id, class_date, step) WHERE deleted_at IS NULL DO NOTHING`)
  }

  async unmark(input: { userId: string; disciplineId: string; classDate: string; step: ReviewStep }): Promise<void> {
    await this.db
      .update(reviewMarks)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(reviewMarks.userId, input.userId),
          eq(reviewMarks.disciplineId, input.disciplineId),
          eq(reviewMarks.classDate, input.classDate),
          eq(reviewMarks.step, input.step),
          isNull(reviewMarks.deletedAt),
        ),
      )
  }

  /** Diário das aulas (por disciplina e data), para mostrar o que foi dado. */
  async summaries(disciplineIds: string[], from: string, to: string): Promise<Map<string, string>> {
    if (disciplineIds.length === 0) return new Map()
    const rows = await this.db
      .select({ disciplineId: classLogs.disciplineId, classDate: classLogs.classDate, summary: classLogs.summary })
      .from(classLogs)
      .where(and(inArray(classLogs.disciplineId, disciplineIds), gte(classLogs.classDate, from), lte(classLogs.classDate, to), isNull(classLogs.deletedAt)))
      .orderBy(classLogs.createdAt)
    const out = new Map<string, string>()
    for (const r of rows) {
      const key = `${r.disciplineId}|${r.classDate}`
      out.set(key, out.has(key) ? `${out.get(key)} · ${r.summary}` : r.summary)
    }
    return out
  }
}
