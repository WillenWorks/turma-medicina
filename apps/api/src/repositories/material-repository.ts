import { and, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'
import { materials } from '../db/schema'

export type NewMaterial = typeof materials.$inferInsert

const columns = {
  id: materials.id,
  title: materials.title,
  url: materials.url,
  kind: materials.kind,
  disciplineId: materials.disciplineId,
  slotId: materials.slotId,
  sessionDate: materials.sessionDate,
  taskId: materials.taskId,
  createdAt: materials.createdAt,
}

export class DefaultMaterialRepository {
  constructor(private readonly db: Db) {}

  async insert(values: NewMaterial): Promise<string> {
    const [row] = await this.db.insert(materials).values(values).returning({ id: materials.id })
    if (!row) {
      throw new Error('insert materials não retornou linha')
    }
    return row.id
  }

  async byId(id: string) {
    const [row] = await this.db.select(columns).from(materials).where(and(eq(materials.id, id), isNull(materials.deletedAt)))
    return row ?? null
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(materials).set({ deletedAt: new Date() }).where(eq(materials.id, id))
  }

  list(filter: { disciplineId?: string; occurrence?: { slotId: string; date: string }; taskIds?: string[] }) {
    if (filter.taskIds && filter.taskIds.length === 0) {
      return Promise.resolve([])
    }
    const conditions: (SQL | undefined)[] = [
      isNull(materials.deletedAt),
      filter.disciplineId ? eq(materials.disciplineId, filter.disciplineId) : undefined,
      filter.occurrence ? and(eq(materials.slotId, filter.occurrence.slotId), eq(materials.sessionDate, filter.occurrence.date)) : undefined,
      filter.taskIds ? inArray(materials.taskId, filter.taskIds) : undefined,
    ]
    return this.db.select(columns).from(materials).where(and(...conditions)).orderBy(desc(materials.createdAt))
  }
}
