import { canPublish, emailByDefault, EVENT_TYPE_LABELS, PERSONAL_EVENT_TYPES, type EventType } from '@turma/shared'
import { formatWhen, type NotificationManager } from './notification-manager'
import type { CreateEventRequest, UpdateEventRequest } from '@turma/shared/schemas'
import { changedFields, changeSummary } from '../lib/change-rules'
import { AppError } from '../lib/errors'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultEventRepository } from '../repositories/event-repository'
import type { UserRow } from '../repositories/types'
import { assertRestorable, type HistoryManager } from './history-manager'

type EventRow = NonNullable<Awaited<ReturnType<DefaultEventRepository['byId']>>>

export class EventManager {
  constructor(
    private readonly eventRepo: DefaultEventRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly notifier?: NotificationManager,
    private readonly history?: HistoryManager,
  ) {}

  async create(user: UserRow, input: CreateEventRequest) {
    const personal = input.visibility === 'pessoal'
    if (!personal && !canPublish(user.role)) {
      throw new AppError('FORBIDDEN', 'Só líder, vice-líder ou admin publicam na agenda da turma.')
    }
    this.checkPersonalType(user, personal, input.type)
    await this.checkReferences(input)

    const id = await this.eventRepo.insert({
      ...this.values(input, personal),
      visibility: input.visibility,
      ownerUserId: personal ? user.id : null,
      createdBy: user.id,
    })
    await this.history?.record(user, 'event', id, 'created')
    if (!personal && (input.notify ?? true)) {
      const when = formatWhen(new Date(input.startsAt), input.allDay)
      await this.notifier?.notifyGroup(input.groupId ?? null, user.id, {
        kind: 'event_created',
        title: `${EVENT_TYPE_LABELS[input.type]}: ${input.title}`,
        body: input.description ? `${when}\n${input.description}` : when,
        link: '/agenda',
        email: input.sendEmail ?? emailByDefault(input.type),
      })
    }
    return { id }
  }

  async update(user: UserRow, id: string, input: UpdateEventRequest) {
    const before = await this.eventRepo.byId(id)
    if (!before) {
      throw new AppError('NOT_FOUND', 'Evento não encontrado.')
    }
    if (!this.canChange(user, before)) {
      throw new AppError('FORBIDDEN', 'Você não pode editar este evento.')
    }
    const personal = before.visibility === 'pessoal'
    this.checkPersonalType(user, personal, input.type)
    await this.checkReferences(input)

    const values = this.values(input, personal)
    const after = { ...values, wearItems: values.wearItems === undefined ? before.wearItems : values.wearItems }
    await this.eventRepo.update(id, after)
    if (this.history) {
      await this.history.recordUpdate(user, 'event', id, await this.history.describeEvent(before), await this.history.describeEvent(after))
    }

    const fields = changedFields(snapshot(before), snapshot(after))
    if (fields.includes('data')) {
      await this.notifier?.resetReminders('event', id)
    }
    // Edição sem mudança real não gera aviso, mesmo com a caixa marcada.
    if (!personal && input.notify && fields.length > 0) {
      await this.notifier?.notifyGroups([before.groupId, after.groupId], user.id, {
        kind: 'event_updated',
        title: `Alteração: ${EVENT_TYPE_LABELS[input.type]} — ${input.title}`,
        body: changeSummary(fields, {
          dateLabel: 'data',
          before: formatWhen(before.startsAt, before.allDay),
          after: formatWhen(after.startsAt, after.allDay),
        }),
        link: '/agenda',
        email: input.sendEmail ?? emailByDefault(input.type),
      })
    }
    return { id }
  }

  async delete(user: UserRow, id: string) {
    const event = await this.eventRepo.ownership(id)
    if (!event) {
      throw new AppError('NOT_FOUND', 'Evento não encontrado.')
    }
    if (!this.canChange(user, event)) {
      throw new AppError('FORBIDDEN', 'Você não pode apagar este evento.')
    }
    await this.eventRepo.softDelete(id)
    await this.history?.record(user, 'event', id, 'deleted')
    return { deleted: true }
  }

  async restore(user: UserRow, id: string) {
    const event = await this.eventRepo.byIdAny(id)
    if (!event) {
      throw new AppError('NOT_FOUND', 'Evento não encontrado.')
    }
    if (!this.canChange(user, event)) {
      throw new AppError('FORBIDDEN', 'Você não pode restaurar este evento.')
    }
    assertRestorable(event.deletedAt)
    await this.eventRepo.restore(id)
    await this.history?.record(user, 'event', id, 'restored')
    return { restored: true }
  }

  /** Compromisso pessoal: só o dono. Da turma: quem publica. */
  private canChange(user: UserRow, event: { visibility: string; ownerUserId: string | null }) {
    const isOwner = event.visibility === 'pessoal' && event.ownerUserId === user.id
    return isOwner || (event.visibility === 'turma' && canPublish(user.role))
  }

  private checkPersonalType(user: UserRow, personal: boolean, type: EventType) {
    if (personal && !canPublish(user.role) && !PERSONAL_EVENT_TYPES.includes(type)) {
      throw new AppError('FORBIDDEN', 'Na agenda pessoal use estudo, revisão ou lembrete.')
    }
  }

  private async checkReferences(input: { disciplineId?: string | null; groupId?: string | null }) {
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    if (input.groupId && !(await this.catalogRepo.groupExists(input.groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'group_id', message: 'não existe' }])
    }
  }

  private values(input: UpdateEventRequest, personal: boolean) {
    return {
      type: input.type,
      title: input.title,
      description: input.description ?? null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      allDay: input.allDay,
      disciplineId: input.disciplineId ?? null,
      groupId: personal ? null : (input.groupId ?? null),
      roomId: input.roomId ?? null,
      // undefined = não mexe (site antigo em cache não manda o campo).
      wearItems: input.wearItems,
    }
  }
}

function snapshot(e: Pick<EventRow, 'type' | 'title' | 'description' | 'startsAt' | 'endsAt' | 'allDay' | 'disciplineId' | 'groupId' | 'wearItems'>) {
  return {
    type: e.type,
    title: e.title,
    description: e.description,
    at: e.startsAt,
    endAt: e.endsAt,
    allDay: e.allDay,
    disciplineId: e.disciplineId,
    groupId: e.groupId,
    wearItems: e.wearItems,
  }
}
