import { and, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { events } from '../db/schema'

export type NewEvent = typeof events.$inferInsert

export class DefaultEventRepository {
  constructor(private readonly db: Db) {}

  async insert(values: NewEvent): Promise<string> {
    const [row] = await this.db.insert(events).values(values).returning({ id: events.id })
    if (!row) {
      throw new Error('insert events não retornou linha')
    }
    return row.id
  }

  async byId(id: string) {
    const [row] = await this.db.select().from(events).where(and(eq(events.id, id), isNull(events.deletedAt)))
    return row ?? null
  }

  async update(id: string, values: Partial<NewEvent>): Promise<void> {
    await this.db.update(events).set(values).where(and(eq(events.id, id), isNull(events.deletedAt)))
  }

  async ownership(id: string) {
    const [row] = await this.db
      .select({ visibility: events.visibility, ownerUserId: events.ownerUserId, groupId: events.groupId })
      .from(events)
      .where(and(eq(events.id, id), isNull(events.deletedAt)))
    return row ?? null
  }

  /** Inclui apagados: desfazer e histórico precisam enxergar o item depois de apagado. */
  async byIdAny(id: string) {
    const [row] = await this.db.select().from(events).where(eq(events.id, id))
    return row ?? null
  }

  async ownershipAny(id: string) {
    const [row] = await this.db.select({ visibility: events.visibility, ownerUserId: events.ownerUserId }).from(events).where(eq(events.id, id))
    return row ?? null
  }

  async restore(id: string): Promise<void> {
    await this.db.update(events).set({ deletedAt: null }).where(eq(events.id, id))
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(events).set({ deletedAt: new Date() }).where(and(eq(events.id, id), isNull(events.deletedAt)))
  }
}
