import { and, desc, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { adminAudit, users } from '../db/schema'

/** Registro das ações de administração (spec 0029). */
export class DefaultAuditRepository {
  constructor(private readonly db: Db) {}

  async insert(entry: { actorId: string; action: string; targetId: string | null; status: number }): Promise<void> {
    await this.db.insert(adminAudit).values(entry)
  }

  list(offset: number, limit: number) {
    return this.db
      .select({
        id: adminAudit.id,
        action: adminAudit.action,
        targetId: adminAudit.targetId,
        status: adminAudit.status,
        createdAt: adminAudit.createdAt,
        actorName: users.name,
        actorRole: users.role,
      })
      .from(adminAudit)
      .leftJoin(users, eq(users.id, adminAudit.actorId))
      .where(and(isNull(adminAudit.deletedAt)))
      .orderBy(desc(adminAudit.createdAt))
      .offset(offset)
      .limit(limit)
  }
}
