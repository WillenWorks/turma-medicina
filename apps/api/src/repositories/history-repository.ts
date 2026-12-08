import { and, desc, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { changeLog, users } from '../db/schema'

export type NewChange = typeof changeLog.$inferInsert

const HISTORY_LIMIT = 50

export class DefaultHistoryRepository {
  constructor(private readonly db: Db) {}

  async insert(values: NewChange): Promise<void> {
    await this.db.insert(changeLog).values(values)
  }

  list(entityType: string, entityId: string) {
    return this.db
      .select({ id: changeLog.id, action: changeLog.action, changes: changeLog.changes, createdAt: changeLog.createdAt, userName: users.name })
      .from(changeLog)
      .leftJoin(users, eq(users.id, changeLog.userId))
      .where(and(eq(changeLog.entityType, entityType), eq(changeLog.entityId, entityId), isNull(changeLog.deletedAt)))
      .orderBy(desc(changeLog.createdAt))
      .limit(HISTORY_LIMIT)
  }
}
