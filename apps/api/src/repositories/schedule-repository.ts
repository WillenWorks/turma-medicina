import { and, asc, eq, gte, isNull, or, sql } from 'drizzle-orm'
import type { WearItem } from '@turma/shared'
import type { Db } from '../db/client'
import { classGroups, classSessions, disciplines, professors, rooms, scheduleSlots } from '../db/schema'
import { slotColumns } from './agenda-repository'

export type NewSlot = typeof scheduleSlots.$inferInsert
export type SessionPatch = Partial<
  Pick<typeof classSessions.$inferInsert, 'status' | 'startTime' | 'endTime' | 'audienceGroupId' | 'roomId' | 'notes' | 'maxGroupSize' | 'wearItems' | 'updatedBy'>
>

export class DefaultScheduleRepository {
  constructor(private readonly db: Db) {}

  /** Linhas da grade que ainda valem em `fromDate` ou depois. */
  listCurrent(termId: string, fromDate: string) {
    return this.db
      .select(slotColumns)
      .from(scheduleSlots)
      .leftJoin(disciplines, eq(disciplines.id, scheduleSlots.disciplineId))
      .leftJoin(classGroups, eq(classGroups.id, scheduleSlots.groupId))
      .leftJoin(rooms, eq(rooms.id, scheduleSlots.roomId))
      .leftJoin(professors, eq(professors.id, scheduleSlots.professorId))
      .where(and(eq(scheduleSlots.termId, termId), isNull(scheduleSlots.deletedAt), or(isNull(scheduleSlots.validUntil), gte(scheduleSlots.validUntil, fromDate))))
      .orderBy(asc(scheduleSlots.weekday), asc(scheduleSlots.startTime))
  }

  async raw(id: string) {
    const [row] = await this.db.select().from(scheduleSlots).where(and(eq(scheduleSlots.id, id), isNull(scheduleSlots.deletedAt)))
    return row ?? null
  }

  async insert(values: NewSlot): Promise<string> {
    const [row] = await this.db.insert(scheduleSlots).values(values).returning({ id: scheduleSlots.id })
    if (!row) {
      throw new Error('insert schedule_slots não retornou linha')
    }
    return row.id
  }

  async updateInPlace(id: string, values: Partial<NewSlot>): Promise<void> {
    await this.db.update(scheduleSlots).set(values).where(eq(scheduleSlots.id, id))
  }

  /** Encerra a linha antiga na véspera e cria a nova — na mesma transação. */
  async split(id: string, closeOn: string, next: NewSlot): Promise<string> {
    return this.db.transaction(async (tx) => {
      await tx.update(scheduleSlots).set({ validUntil: closeOn }).where(eq(scheduleSlots.id, id))
      const [row] = await tx.insert(scheduleSlots).values(next).returning({ id: scheduleSlots.id })
      if (!row) {
        throw new Error('insert schedule_slots não retornou linha')
      }
      return row.id
    })
  }

  /** Muda a própria linha (vale para as aulas passadas e futuras dela); `resetDate` desfaz o ajuste desse dia. */
  async setSlotWearItems(id: string, wearItems: WearItem[], resetDate?: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.update(scheduleSlots).set({ wearItems }).where(eq(scheduleSlots.id, id))
      if (resetDate) {
        await tx
          .update(classSessions)
          .set({ wearItems: null })
          .where(and(eq(classSessions.slotId, id), eq(classSessions.sessionDate, resetDate), isNull(classSessions.deletedAt)))
      }
    })
  }

  async close(id: string, closeOn: string): Promise<void> {
    await this.db.update(scheduleSlots).set({ validUntil: closeOn }).where(eq(scheduleSlots.id, id))
  }

  async softDelete(id: string): Promise<void> {
    await this.db.update(scheduleSlots).set({ deletedAt: new Date() }).where(eq(scheduleSlots.id, id))
  }

  async sessionByKey(slotId: string, date: string) {
    const [row] = await this.db
      .select()
      .from(classSessions)
      .where(and(eq(classSessions.slotId, slotId), eq(classSessions.sessionDate, date), isNull(classSessions.deletedAt)))
    return row ?? null
  }

  async sessionById(id: string) {
    const [row] = await this.db.select().from(classSessions).where(and(eq(classSessions.id, id), isNull(classSessions.deletedAt)))
    return row ?? null
  }

  /** Cria a ocorrência se ainda não existe (seguro com requisições simultâneas). */
  async ensureSession(slotId: string, date: string): Promise<string> {
    await this.db.execute(sql`
      INSERT INTO class_sessions (slot_id, session_date) VALUES (${slotId}, ${date})
      ON CONFLICT (slot_id, session_date) WHERE deleted_at IS NULL DO NOTHING`)
    const row = await this.sessionByKey(slotId, date)
    if (!row) {
      throw new Error('class_session não encontrada após upsert')
    }
    return row.id
  }

  async updateSession(id: string, patch: SessionPatch): Promise<void> {
    await this.db.update(classSessions).set(patch).where(eq(classSessions.id, id))
  }
}
