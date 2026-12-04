import { and, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { accessRequests } from '../db/schema'
import type { AccessRequestRepository } from './types'

export class DefaultAccessRequestRepository implements AccessRequestRepository {
  constructor(private readonly db: Db) {}

  async hasPending(userId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: accessRequests.id })
      .from(accessRequests)
      .where(and(eq(accessRequests.userId, userId), eq(accessRequests.status, 'pending'), isNull(accessRequests.deletedAt)))
      .limit(1)
    return rows.length > 0
  }

  async create(userId: string, codigo: string | null, reason: 'name_mismatch' | 'already_linked'): Promise<void> {
    await this.db.insert(accessRequests).values({ userId, informedCodigo: codigo, reason })
  }
}
