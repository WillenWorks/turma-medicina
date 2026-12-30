import { EVENT_TYPE_LABELS, MATERIAL_CATEGORY_LABELS, wearItemsText, type EventType, type HistoryAction, type HistoryEntityType, type HistoryEntry, type MaterialCategory, type WearItem } from '@turma/shared'
import { AppError } from '../lib/errors'
import { readableDiff, restoreCheck, shortText, type HistoryChange, type Readable } from '../lib/history-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultEventRepository } from '../repositories/event-repository'
import type { DefaultHistoryRepository } from '../repositories/history-repository'
import type { UserRow } from '../repositories/types'
import { formatWhen } from './notification-manager'

interface EventLike {
  type: string
  title: string
  description: string | null
  startsAt: Date
  endsAt: Date | null
  allDay: boolean
  disciplineId: string | null
  groupId: string | null
  wearItems: WearItem[] | null
}

interface TaskLike {
  title: string
  description: string | null
  dueAt: Date | null
  disciplineId: string | null
  groupId: string | null
}

interface MaterialLike {
  title: string
  category: string
  url: string | null
  fileName: string | null
}

/** Desfazer só vale para item apagado há no máximo 10 minutos. */
export function assertRestorable(deletedAt: Date | null, now = new Date()) {
  const check = restoreCheck(deletedAt, now)
  if (check === 'not_deleted') throw new AppError('VALIDATION', 'Este item não está apagado.')
  if (check === 'expired') throw new AppError('VALIDATION', 'O prazo para desfazer (10 minutos) já passou.')
}

/** Histórico de alterações (spec 0011): quem mudou o quê, com valores legíveis. */
export class HistoryManager {
  constructor(
    private readonly historyRepo: DefaultHistoryRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly eventRepo: DefaultEventRepository,
    private readonly log: { error: (obj: unknown, msg: string) => void } = console,
  ) {}

  /**
   * Grava uma linha do histórico. Falha aqui não desfaz a mudança já feita (o histórico é secundário),
   * mas fica no log com a causa.
   */
  async record(user: UserRow, entityType: HistoryEntityType, entityId: string, action: HistoryAction, changes: HistoryChange[] = []) {
    try {
      await this.historyRepo.insert({ entityType, entityId, userId: user.id, action, changes })
    } catch (err) {
      this.log.error({ err, entityType, entityId, action }, 'falha ao gravar histórico')
    }
  }

  /** Edição: grava só se algo mudou de fato. */
  async recordUpdate(user: UserRow, entityType: HistoryEntityType, entityId: string, before: Readable, after: Readable) {
    const changes = readableDiff(before, after)
    if (changes.length > 0) await this.record(user, entityType, entityId, 'updated', changes)
  }

  async list(user: UserRow, entityType: HistoryEntityType, entityId: string): Promise<HistoryEntry[]> {
    if (entityType === 'event') {
      // Compromisso pessoal: só o dono vê (inclusive o histórico).
      const event = await this.eventRepo.ownershipAny(entityId)
      if (!event || (event.visibility === 'pessoal' && event.ownerUserId !== user.id)) {
        throw new AppError('NOT_FOUND', 'Evento não encontrado.')
      }
    }
    const rows = await this.historyRepo.list(entityType, entityId)
    return rows.map((r) => ({
      id: r.id,
      action: r.action as HistoryAction,
      userName: r.userName ?? 'Conta removida',
      createdAt: r.createdAt.toISOString(),
      changes: r.changes,
    }))
  }

  async describeEvent(e: EventLike): Promise<Readable> {
    const names = await this.catalogRepo.names(e)
    return {
      título: e.title,
      tipo: EVENT_TYPE_LABELS[e.type as EventType] ?? e.type,
      data: formatWhen(e.startsAt, e.allDay),
      término: e.endsAt && !e.allDay ? formatWhen(e.endsAt) : null,
      disciplina: names.discipline,
      turma: names.group ?? 'Todos',
      detalhes: shortText(e.description),
      'vestir/levar': wearItemsText(e.wearItems),
    }
  }

  async describeTask(t: TaskLike): Promise<Readable> {
    const names = await this.catalogRepo.names(t)
    return {
      título: t.title,
      prazo: t.dueAt ? formatWhen(t.dueAt) : 'sem prazo',
      disciplina: names.discipline,
      turma: names.group ?? 'Todos',
      detalhes: shortText(t.description),
    }
  }

  describeMaterial(m: MaterialLike): Readable {
    return {
      título: m.title,
      categoria: MATERIAL_CATEGORY_LABELS[m.category as MaterialCategory] ?? m.category,
      link: m.url,
      arquivo: m.fileName,
    }
  }
}
