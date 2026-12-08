import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { pushSubscriptions } from '../db/schema'

const columns = {
  id: pushSubscriptions.id,
  endpoint: pushSubscriptions.endpoint,
  p256dh: pushSubscriptions.p256dh,
  auth: pushSubscriptions.auth,
  deviceName: pushSubscriptions.deviceName,
  lastSuccessAt: pushSubscriptions.lastSuccessAt,
  createdAt: pushSubscriptions.createdAt,
}

export class DefaultPushRepository {
  constructor(private readonly db: Db) {}

  /** O mesmo navegador pode trocar de conta: o endereço passa para quem se inscreveu por último. */
  async upsert(values: { userId: string; endpoint: string; p256dh: string; auth: string; deviceName: string }): Promise<string> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: pushSubscriptions.id })
        .from(pushSubscriptions)
        .where(and(eq(pushSubscriptions.endpoint, values.endpoint), isNull(pushSubscriptions.deletedAt)))
      if (existing) {
        await tx
          .update(pushSubscriptions)
          .set({ userId: values.userId, p256dh: values.p256dh, auth: values.auth, deviceName: values.deviceName, failureCount: 0 })
          .where(eq(pushSubscriptions.id, existing.id))
        return existing.id
      }
      const [row] = await tx.insert(pushSubscriptions).values(values).returning({ id: pushSubscriptions.id })
      if (!row) throw new Error('insert push_subscriptions não retornou linha')
      return row.id
    })
  }

  byUser(userId: string) {
    return this.db
      .select(columns)
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.userId, userId), isNull(pushSubscriptions.deletedAt)))
      .orderBy(pushSubscriptions.createdAt)
  }

  /** Remove só se o aparelho for da pessoa. Devolve se removeu. */
  async removeOwned(userId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .update(pushSubscriptions)
      .set({ deletedAt: new Date() })
      .where(and(eq(pushSubscriptions.id, id), eq(pushSubscriptions.userId, userId), isNull(pushSubscriptions.deletedAt)))
      .returning({ id: pushSubscriptions.id })
    return rows.length > 0
  }

  async remove(id: string): Promise<void> {
    await this.db.update(pushSubscriptions).set({ deletedAt: new Date() }).where(eq(pushSubscriptions.id, id))
  }

  async markSuccess(id: string): Promise<void> {
    await this.db.update(pushSubscriptions).set({ lastSuccessAt: new Date(), failureCount: 0 }).where(eq(pushSubscriptions.id, id))
  }

  /** Devolve o total de falhas seguidas (para desistir do aparelho depois de várias). */
  async markFailure(id: string): Promise<number> {
    const [row] = await this.db
      .update(pushSubscriptions)
      .set({ failureCount: sql`${pushSubscriptions.failureCount} + 1` })
      .where(eq(pushSubscriptions.id, id))
      .returning({ failures: pushSubscriptions.failureCount })
    return row?.failures ?? 0
  }
}
