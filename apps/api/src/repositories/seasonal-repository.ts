import { and, asc, desc, eq, gte, isNotNull, isNull, lte } from 'drizzle-orm'
import type { Db } from '../db/client'
import { seasonalMessages, siteSettings } from '../db/schema'

export type SeasonalMessageRow = typeof seasonalMessages.$inferSelect

/** Configurações do site (spec 0032) e mensagens programadas. */
export class DefaultSeasonalRepository {
  constructor(private readonly db: Db) {}

  async getSetting(key: string): Promise<unknown> {
    const [row] = await this.db
      .select({ value: siteSettings.value })
      .from(siteSettings)
      .where(and(eq(siteSettings.key, key), isNull(siteSettings.deletedAt)))
    return row?.value ?? null
  }

  async setSetting(key: string, value: unknown, userId: string): Promise<void> {
    const updated = await this.db
      .update(siteSettings)
      .set({ value, updatedBy: userId })
      .where(and(eq(siteSettings.key, key), isNull(siteSettings.deletedAt)))
      .returning({ id: siteSettings.id })
    if (updated.length === 0) {
      await this.db.insert(siteSettings).values({ key, value, updatedBy: userId })
    }
  }

  list(): Promise<SeasonalMessageRow[]> {
    return this.db.select().from(seasonalMessages).where(isNull(seasonalMessages.deletedAt)).orderBy(desc(seasonalMessages.publishAt))
  }

  async find(id: string): Promise<SeasonalMessageRow | undefined> {
    const [row] = await this.db
      .select()
      .from(seasonalMessages)
      .where(and(eq(seasonalMessages.id, id), isNull(seasonalMessages.deletedAt)))
    return row
  }

  async insert(values: typeof seasonalMessages.$inferInsert): Promise<string> {
    const [row] = await this.db.insert(seasonalMessages).values(values).returning({ id: seasonalMessages.id })
    if (!row) throw new Error('insert seasonal_messages não retornou linha')
    return row.id
  }

  /** Só altera se ainda não saiu (a checagem fica no WHERE para não correr com a publicação). */
  async updateUnpublished(id: string, values: Partial<typeof seasonalMessages.$inferInsert>): Promise<boolean> {
    const rows = await this.db
      .update(seasonalMessages)
      .set(values)
      .where(and(eq(seasonalMessages.id, id), isNull(seasonalMessages.deletedAt), isNull(seasonalMessages.publishedAt)))
      .returning({ id: seasonalMessages.id })
    return rows.length > 0
  }

  due(now: Date): Promise<SeasonalMessageRow[]> {
    return this.db
      .select()
      .from(seasonalMessages)
      .where(and(isNull(seasonalMessages.deletedAt), isNull(seasonalMessages.publishedAt), lte(seasonalMessages.publishAt, now)))
      .orderBy(asc(seasonalMessages.publishAt))
  }

  /** Reserva a mensagem para publicar: só uma chamada ganha, mesmo com duas rodando ao mesmo tempo. */
  async claim(id: string, now: Date): Promise<boolean> {
    const rows = await this.db
      .update(seasonalMessages)
      .set({ publishedAt: now })
      .where(and(eq(seasonalMessages.id, id), isNull(seasonalMessages.publishedAt), isNull(seasonalMessages.deletedAt)))
      .returning({ id: seasonalMessages.id })
    return rows.length > 0
  }

  async unclaim(id: string): Promise<void> {
    await this.db.update(seasonalMessages).set({ publishedAt: null }).where(and(eq(seasonalMessages.id, id), isNull(seasonalMessages.announcementId)))
  }

  async setAnnouncement(id: string, announcementId: string): Promise<void> {
    await this.db.update(seasonalMessages).set({ announcementId }).where(eq(seasonalMessages.id, id))
  }

  /** Publicadas desde `since` que abrem como janela. */
  recentModals(since: Date): Promise<SeasonalMessageRow[]> {
    return this.db
      .select()
      .from(seasonalMessages)
      .where(and(isNull(seasonalMessages.deletedAt), isNotNull(seasonalMessages.publishedAt), gte(seasonalMessages.publishedAt, since), eq(seasonalMessages.showModal, true)))
      .orderBy(asc(seasonalMessages.publishedAt))
  }
}
