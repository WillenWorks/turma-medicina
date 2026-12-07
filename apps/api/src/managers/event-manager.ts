import { canPublish, EVENT_TYPE_LABELS, PERSONAL_EVENT_TYPES } from '@turma/shared'
import { formatWhen, type NotificationManager } from './notification-manager'
import type { CreateEventRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultEventRepository } from '../repositories/event-repository'
import type { UserRow } from '../repositories/types'

export class EventManager {
  constructor(
    private readonly eventRepo: DefaultEventRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly notifier?: NotificationManager,
  ) {}

  async create(user: UserRow, input: CreateEventRequest) {
    const personal = input.visibility === 'pessoal'
    if (!personal && !canPublish(user.role)) {
      throw new AppError('FORBIDDEN', 'Só líder, vice-líder ou admin publicam na agenda da turma.')
    }
    if (personal && !canPublish(user.role) && !PERSONAL_EVENT_TYPES.includes(input.type)) {
      throw new AppError('FORBIDDEN', 'Na agenda pessoal use estudo, revisão ou lembrete.')
    }
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    if (input.groupId && !(await this.catalogRepo.groupExists(input.groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'group_id', message: 'não existe' }])
    }

    const id = await this.eventRepo.insert({
      type: input.type,
      title: input.title,
      description: input.description ?? null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      allDay: input.allDay,
      disciplineId: input.disciplineId ?? null,
      groupId: personal ? null : (input.groupId ?? null),
      roomId: input.roomId ?? null,
      visibility: input.visibility,
      ownerUserId: personal ? user.id : null,
      createdBy: user.id,
    })
    if (!personal) {
      const when = formatWhen(new Date(input.startsAt), input.allDay)
      await this.notifier?.notifyGroup(input.groupId ?? null, user.id, {
        kind: 'event_created',
        title: `${EVENT_TYPE_LABELS[input.type]}: ${input.title}`,
        body: input.description ? `${when}
${input.description}` : when,
        link: '/agenda',
        email: input.type === 'prova' || input.type === 'trabalho',
      })
    }
    return { id }
  }

  async delete(user: UserRow, id: string) {
    const event = await this.eventRepo.ownership(id)
    if (!event) {
      throw new AppError('NOT_FOUND', 'Evento não encontrado.')
    }
    const isOwner = event.visibility === 'pessoal' && event.ownerUserId === user.id
    const canDeleteTurma = event.visibility === 'turma' && canPublish(user.role)
    if (!isOwner && !canDeleteTurma) {
      throw new AppError('FORBIDDEN', 'Você não pode apagar este evento.')
    }
    await this.eventRepo.softDelete(id)
    return { deleted: true }
  }
}
