import { and, desc, eq, inArray, isNotNull, isNull, lt, sql, type SQL } from 'drizzle-orm'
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
  category: materials.category,
  storagePath: materials.storagePath,
  fileName: materials.fileName,
  sizeBytes: materials.sizeBytes,
  mimeType: materials.mimeType,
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

  async update(id: string, values: Pick<NewMaterial, 'title' | 'category' | 'url' | 'kind' | 'driveFileId'>): Promise<void> {
    await this.db.update(materials).set(values).where(and(eq(materials.id, id), isNull(materials.deletedAt)))
  }

  /** Bytes ocupados no Storage pelos arquivos que ainda existem. */
  async storageUsage(): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(${materials.sizeBytes}), 0)` })
      .from(materials)
      .where(and(isNull(materials.deletedAt), eq(materials.kind, 'file')))
    return Number(row?.total ?? 0)
  }

  /** Inclui apagados: o desfazer precisa enxergar o material depois de apagado. */
  async byIdAny(id: string) {
    const [row] = await this.db.select({ ...columns, deletedAt: materials.deletedAt, filePurgedAt: materials.filePurgedAt }).from(materials).where(eq(materials.id, id))
    return row ?? null
  }

  async restore(id: string): Promise<void> {
    await this.db.update(materials).set({ deletedAt: null }).where(eq(materials.id, id))
  }

  /** Arquivos apagados há mais tempo que o prazo de desfazer e ainda no Storage. */
  filesToPurge(deletedBefore: Date, limit: number) {
    return this.db
      .select({ id: materials.id, storagePath: materials.storagePath })
      .from(materials)
      .where(
        and(
          eq(materials.kind, 'file'),
          isNotNull(materials.deletedAt),
          lt(materials.deletedAt, deletedBefore),
          isNull(materials.filePurgedAt),
        ),
      )
      .limit(limit)
  }

  async markPurged(id: string): Promise<void> {
    await this.db.update(materials).set({ filePurgedAt: new Date() }).where(eq(materials.id, id))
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
