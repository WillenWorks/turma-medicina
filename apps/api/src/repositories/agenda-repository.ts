import { and, eq, gte, inArray, isNull, lte, or, sql } from 'drizzle-orm'
import type { SessionStatus } from '@turma/shared'
import type { Db } from '../db/client'
import { classGroups, classSessions, disciplines, events, professors, rooms, scheduleSlots } from '../db/schema'
import { occurrenceKey, type SlotOverride } from '../lib/occurrence'

const NO_MATCH = '00000000-0000-0000-0000-000000000000'

export const slotColumns = {
  id: scheduleSlots.id,
  weekday: scheduleSlots.weekday,
  startTime: scheduleSlots.startTime,
  endTime: scheduleSlots.endTime,
  validFrom: scheduleSlots.validFrom,
  validUntil: scheduleSlots.validUntil,
  kind: scheduleSlots.kind,
  notes: scheduleSlots.notes,
  disciplineId: scheduleSlots.disciplineId,
  disciplineName: disciplines.name,
  disciplineShortName: disciplines.shortName,
  color: disciplines.color,
  groupId: scheduleSlots.groupId,
  groupCode: classGroups.code,
  roomName: rooms.name,
  professorId: scheduleSlots.professorId,
  professorName: professors.name,
  wearItems: scheduleSlots.wearItems,
}

export class DefaultAgendaRepository {
  constructor(private readonly db: Db) {}

  private slotQuery() {
    return this.db
      .select(slotColumns)
      .from(scheduleSlots)
      .leftJoin(disciplines, eq(disciplines.id, scheduleSlots.disciplineId))
      .leftJoin(classGroups, eq(classGroups.id, scheduleSlots.groupId))
      .leftJoin(rooms, eq(rooms.id, scheduleSlots.roomId))
      .leftJoin(professors, eq(professors.id, scheduleSlots.professorId))
  }

  /** Grade fixa cujo período de validade cruza [fromDate, toDate] (datas locais). */
  slots(termId: string, fromDate: string, toDate: string) {
    return this.slotQuery().where(
      and(
        eq(scheduleSlots.termId, termId),
        isNull(scheduleSlots.deletedAt),
        lte(scheduleSlots.validFrom, toDate),
        or(isNull(scheduleSlots.validUntil), gte(scheduleSlots.validUntil, fromDate)),
      ),
    )
  }

  async slotById(id: string) {
    const [row] = await this.slotQuery().where(and(eq(scheduleSlots.id, id), isNull(scheduleSlots.deletedAt)))
    return row ?? null
  }

  async roomNameById(id: string): Promise<string | null> {
    const [row] = await this.db.select({ name: rooms.name }).from(rooms).where(and(eq(rooms.id, id), isNull(rooms.deletedAt)))
    return row?.name ?? null
  }

  async overrides(fromDate: string, toDate: string): Promise<Map<string, SlotOverride>> {
    const rows = await this.db
      .select({
        slotId: classSessions.slotId,
        sessionDate: classSessions.sessionDate,
        status: classSessions.status,
        startTime: classSessions.startTime,
        endTime: classSessions.endTime,
        audienceGroupId: classSessions.audienceGroupId,
        audienceGroupCode: classGroups.code,
        roomName: rooms.name,
        notes: classSessions.notes,
        wearItems: classSessions.wearItems,
      })
      .from(classSessions)
      .leftJoin(classGroups, eq(classGroups.id, classSessions.audienceGroupId))
      .leftJoin(rooms, eq(rooms.id, classSessions.roomId))
      .where(and(isNull(classSessions.deletedAt), gte(classSessions.sessionDate, fromDate), lte(classSessions.sessionDate, toDate)))
    return new Map(rows.map((r) => [occurrenceKey(r.slotId, r.sessionDate), { ...r, status: r.status as SessionStatus }]))
  }

  /** Eventos da turma visíveis para os grupos + compromissos pessoais do usuário. */
  events(groupIds: string[] | null, userId: string, from: Date, to: Date) {
    const turmaVisible = groupIds
      ? and(eq(events.visibility, 'turma'), or(isNull(events.groupId), inArray(events.groupId, groupIds.length ? groupIds : [NO_MATCH])))
      : eq(events.visibility, 'turma')
    return this.db
      .select({
        id: events.id,
        type: events.type,
        title: events.title,
        description: events.description,
        startsAt: events.startsAt,
        endsAt: events.endsAt,
        allDay: events.allDay,
        visibility: events.visibility,
        disciplineId: events.disciplineId,
        disciplineShortName: disciplines.shortName,
        color: disciplines.color,
        groupId: events.groupId,
        groupCode: classGroups.code,
        roomName: rooms.name,
        wearItems: events.wearItems,
      })
      .from(events)
      .leftJoin(disciplines, eq(disciplines.id, events.disciplineId))
      .leftJoin(classGroups, eq(classGroups.id, events.groupId))
      .leftJoin(rooms, eq(rooms.id, events.roomId))
      .where(
        and(
          isNull(events.deletedAt),
          lte(events.startsAt, to),
          gte(sql`coalesce(${events.endsAt}, ${events.startsAt})`, from),
          or(turmaVisible, and(eq(events.visibility, 'pessoal'), eq(events.ownerUserId, userId))),
        ),
      )
      .orderBy(events.startsAt)
  }
}
