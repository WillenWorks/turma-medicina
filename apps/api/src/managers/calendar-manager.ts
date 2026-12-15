import { forCohort } from '../lib/cohort-url'
import { mailLabel } from '../lib/cohort-policy'
import { currentPolicy } from '../lib/tenant-context'
import { createHash, randomBytes } from 'node:crypto'
import { EVENT_TYPE_LABELS, type AgendaItem, type EventType } from '@turma/shared'
import { AppError } from '../lib/errors'
import { buildIcs, type IcsEvent } from '../lib/ics'
import type { DefaultUserRepository } from '../repositories/user-repository'
import type { UserRow } from '../repositories/types'
import type { AgendaManager } from './agenda-manager'
import { userScope } from './scope'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { TaskManager } from './task-manager'

const DAY_MS = 86_400_000
const PAST_DAYS = 14
const FUTURE_DAYS = 120
/** A agenda aceita no máximo ~2 meses por consulta; o arquivo junta vários pedaços. */
const CHUNK_DAYS = 60
const MAX_TASKS = 100
const TOKEN_BYTES = 24
const EXAM_TYPES = new Set(['prova', 'trabalho'])

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export class CalendarManager {
  constructor(
    private readonly agendaManager: AgendaManager,
    private readonly taskManager: TaskManager,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly users: DefaultUserRepository,
    private readonly publicApiUrl: string,
  ) {}

  async icsFor(user: UserRow, includeAreaVerde: boolean, now = new Date()): Promise<string> {
    const from = new Date(now.getTime() - PAST_DAYS * DAY_MS)
    const to = new Date(now.getTime() + FUTURE_DAYS * DAY_MS)

    const agenda: AgendaItem[] = []
    for (let start = from; start < to; start = new Date(start.getTime() + CHUNK_DAYS * DAY_MS)) {
      const end = new Date(Math.min(start.getTime() + CHUNK_DAYS * DAY_MS, to.getTime()))
      agenda.push(...(await this.agendaManager.agenda(user, start, end)))
    }
    const unique = [...new Map(agenda.map((i) => [i.id, i])).values()]

    const tasks = await this.taskManager.query({
      userId: user.id,
      scope: await userScope(this.catalogRepo, user),
      filter: 'pendentes',
      offset: 0,
      limit: MAX_TASKS,
    })

    const events: IcsEvent[] = [
      ...unique.filter((i) => includeAreaVerde || i.type !== 'area_verde').map(toIcsEvent),
      ...tasks.items
        .filter((t) => t.dueAt)
        .map((t) => ({
          uid: `task-${t.id}`,
          title: `Prazo: ${t.title}`,
          start: new Date(t.dueAt as string),
          end: null,
          allDay: false,
          location: null,
          description: [t.disciplineShortName, t.description].filter(Boolean).join('\n') || null,
          cancelled: false,
        })),
    ]
    return buildIcs({ name: `${mailLabel(currentPolicy())} — ${user.name.split(' ')[0]}`, now, events })
  }

  /** Gera um link novo (o anterior para de funcionar). O token só existe em claro nesta resposta. */
  async createLink(user: UserRow): Promise<{ url: string }> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    await this.users.setCalendarTokenHash(user.id, hashToken(token))
    return { url: `${forCohort(this.publicApiUrl)}/calendar/feed?token=${token}` }
  }

  async icsForToken(token: string, includeAreaVerde: boolean): Promise<string> {
    const user = await this.users.byCalendarTokenHash(hashToken(token))
    if (!user) {
      throw new AppError('NOT_FOUND', 'Link de agenda inválido ou substituído.')
    }
    return this.icsFor(user, includeAreaVerde)
  }
}

function toIcsEvent(item: AgendaItem): IcsEvent {
  const prefix = item.source === 'event' && EXAM_TYPES.has(item.type) ? `${EVENT_TYPE_LABELS[item.type as EventType]}: ` : ''
  const group = item.groupCode && item.groupCode !== 'P1' ? ` (${item.groupCode})` : ''
  return {
    uid: item.id,
    title: `${prefix}${item.title}${group}`,
    start: new Date(item.startsAt),
    end: item.endsAt ? new Date(item.endsAt) : null,
    allDay: item.allDay,
    location: item.roomName,
    description: [item.professorName && `Prof.: ${item.professorName}`, item.description].filter(Boolean).join('\n') || null,
    cancelled: item.status === 'cancelada',
  }
}
