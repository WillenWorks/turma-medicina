import type { AgendaItem, EventType, SlotKind, Visibility, WearItem } from '@turma/shared'
import { addDays, isoWeekday, localDateInZone, localToUtc, SLOT_KIND_LABELS } from '@turma/shared'
import { AppError } from '../lib/errors'
import { effectiveScope, type ScopeChoice } from '../lib/scope-rules'
import { occurrenceKey, type SlotOverride } from '../lib/occurrence'
import type { DefaultAgendaRepository } from '../repositories/agenda-repository'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { UserRow } from '../repositories/types'

export interface SlotRow {
  id: string
  weekday: number
  startTime: string
  endTime: string
  validFrom: string
  validUntil: string | null
  kind: string
  notes: string | null
  disciplineId: string | null
  disciplineName: string | null
  disciplineShortName: string | null
  color: string | null
  groupId: string | null
  groupCode: string | null
  roomName: string | null
  professorName: string | null
  wearItems: WearItem[] | null
}

export type ExpandedItem = AgendaItem & { groupId: string | null }

const MAX_RANGE_DAYS = 62

/** O grupo vê o que é dele e o que é de qualquer ancestral (A1 vê A e o período), nunca dos irmãos. */
export function groupScope(memberOf: string[], groups: { id: string; parentId: string | null }[]): Set<string> {
  const parentOf = new Map(groups.map((g) => [g.id, g.parentId]))
  const scope = new Set<string>()
  for (const start of memberOf) {
    let current: string | null | undefined = start
    while (current && !scope.has(current)) {
      scope.add(current)
      current = parentOf.get(current)
    }
  }
  return scope
}

export function expandSlots(
  slots: SlotRow[],
  from: Date,
  to: Date,
  timeZone: string,
  overrides: ReadonlyMap<string, SlotOverride> = new Map(),
): ExpandedItem[] {
  const items: ExpandedItem[] = []
  const lastDay = localDateInZone(to, timeZone)
  for (let day = localDateInZone(from, timeZone); day <= lastDay; day = addDays(day, 1)) {
    const weekday = isoWeekday(day)
    for (const s of slots) {
      if (s.weekday !== weekday || day < s.validFrom || (s.validUntil !== null && day > s.validUntil)) {
        continue
      }
      const o = overrides.get(occurrenceKey(s.id, day))
      const startsAt = localToUtc(day, o?.startTime ?? s.startTime, timeZone)
      if (startsAt < from || startsAt > to) {
        continue
      }
      items.push({
        id: occurrenceKey(s.id, day),
        source: 'slot',
        title: s.disciplineName ?? SLOT_KIND_LABELS[s.kind as SlotKind] ?? 'Aula',
        type: s.kind as SlotKind,
        startsAt: startsAt.toISOString(),
        endsAt: localToUtc(day, o?.endTime ?? s.endTime, timeZone).toISOString(),
        allDay: false,
        disciplineId: s.disciplineId,
        disciplineShortName: s.disciplineShortName,
        color: s.color,
        groupId: o?.audienceGroupId ?? s.groupId,
        groupCode: o?.audienceGroupId ? o.audienceGroupCode : s.groupCode,
        roomName: o?.roomName ?? s.roomName,
        professorName: s.professorName,
        visibility: 'turma',
        description: o?.notes ?? s.notes,
        slotId: s.id,
        sessionDate: day,
        status: o?.status ?? 'normal',
        wearItems: o?.wearItems ?? s.wearItems,
      })
    }
  }
  return items
}

export class AgendaManager {
  constructor(
    private readonly agendaRepo: DefaultAgendaRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly timeZone: string,
  ) {}

  async agenda(user: UserRow, from: Date, to: Date, groupId?: string, choice: ScopeChoice = 'mine'): Promise<AgendaItem[]> {
    if (to <= from || to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
      throw new AppError('VALIDATION', `Intervalo inválido (máximo ${MAX_RANGE_DAYS} dias).`)
    }
    const term = await this.catalogRepo.currentTerm()
    if (!term) {
      return []
    }

    // Liderança pode ver a agenda da turma inteira (todas as subturmas de uma vez).
    const scope = !groupId && effectiveScope(user.role, choice, []) === null ? null : await this.resolveScope(user, term.id, groupId)
    const fromDate = localDateInZone(from, this.timeZone)
    const toDate = localDateInZone(to, this.timeZone)

    // A grade vem inteira e é filtrada depois: uma exceção pode mudar o público da aula ("hoje A e B juntas").
    const [slots, overrides, events] = await Promise.all([
      this.agendaRepo.slots(term.id, fromDate, toDate),
      this.agendaRepo.overrides(fromDate, toDate),
      this.agendaRepo.events(scope, user.id, from, to),
    ])

    const visible = (gid: string | null) => !scope || gid === null || scope.includes(gid)
    const slotItems = expandSlots(slots, from, to, this.timeZone, overrides).filter((i) => visible(i.groupId))

    const eventItems: AgendaItem[] = events.map((e) => ({
      id: e.id,
      source: 'event',
      title: e.title,
      type: e.type as EventType,
      startsAt: e.startsAt.toISOString(),
      endsAt: e.endsAt?.toISOString() ?? null,
      allDay: e.allDay,
      disciplineId: e.disciplineId,
      disciplineShortName: e.disciplineShortName,
      color: e.color,
      groupId: e.groupId,
      groupCode: e.groupCode,
      roomName: e.roomName,
      professorName: null,
      visibility: e.visibility as Visibility,
      description: e.description,
      slotId: null,
      sessionDate: null,
      status: 'normal',
      wearItems: e.wearItems,
    }))

    return [...slotItems, ...eventItems].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
  }

  /** null = sem filtro (quem não tem turma, ex. admin sem matrícula, vê tudo). */
  private async resolveScope(user: UserRow, termId: string, groupId?: string): Promise<string[] | null> {
    const groups = await this.catalogRepo.groups(termId)
    if (groupId) {
      if (!groups.some((g) => g.id === groupId)) {
        throw new AppError('NOT_FOUND', 'Turma não encontrada.')
      }
      return [...groupScope([groupId], groups)]
    }
    if (!user.studentId) {
      return null
    }
    const mine = await this.catalogRepo.groupIdsOfStudent(user.studentId)
    return [...groupScope(mine.map((g) => g.id), groups)]
  }
}
