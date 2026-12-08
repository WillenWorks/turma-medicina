import type { MaterialCategory, MaterialKind, MaterialResponse, PaginationData, TaskResponse } from '@turma/shared'
import type { CreateTaskRequest, ListTasksRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { assertRestorable, type HistoryManager } from './history-manager'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultMaterialRepository } from '../repositories/material-repository'
import type { DefaultTaskRepository, TaskQuery } from '../repositories/task-repository'
import type { UserRow } from '../repositories/types'
import { changedFields, changeSummary } from '../lib/change-rules'
import { canSeeGroup, effectiveScope } from '../lib/scope-rules'
import { audienceCounts, userScope } from './scope'
import { formatWhen, type NotificationManager } from './notification-manager'
import type { SessionManager } from './session-manager'

type MaterialRow = Awaited<ReturnType<DefaultMaterialRepository['list']>>[number]

export const toMaterialResponse = (m: MaterialRow): MaterialResponse => ({
  id: m.id,
  title: m.title,
  url: m.url,
  kind: m.kind as MaterialKind,
  category: m.category as MaterialCategory,
  fileName: m.fileName,
  sizeBytes: m.sizeBytes,
  mimeType: m.mimeType,
  disciplineId: m.disciplineId,
  slotId: m.slotId,
  sessionDate: m.sessionDate,
  taskId: m.taskId,
  createdAt: m.createdAt.toISOString(),
})

export class TaskManager {
  constructor(
    private readonly taskRepo: DefaultTaskRepository,
    private readonly materialRepo: DefaultMaterialRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly sessionManager: SessionManager,
    private readonly notifier?: NotificationManager,
    private readonly history?: HistoryManager,
  ) {}

  async list(user: UserRow, req: ListTasksRequest): Promise<PaginationData<TaskResponse>> {
    const scope = effectiveScope(user.role, req.scope, await userScope(this.catalogRepo, user))
    return this.query({ userId: user.id, scope, filter: req.filter, disciplineId: req.disciplineId, offset: req.offset, limit: req.limit })
  }

  /** Consulta genérica (usada também pela página da aula e da disciplina). */
  async query(q: TaskQuery): Promise<PaginationData<TaskResponse>> {
    const [{ rows, total }, counts] = await Promise.all([this.taskRepo.list(q), audienceCounts(this.catalogRepo)])
    const materials = await this.materialRepo.list({ taskIds: rows.map((r) => r.id) })
    const items = rows.map((r) => ({
      ...r,
      dueAt: r.dueAt?.toISOString() ?? null,
      audienceCount: r.groupId ? (counts.byGroup.get(r.groupId) ?? 0) : counts.total,
      materials: materials.filter((m) => m.taskId === r.id).map(toMaterialResponse),
    }))
    return { items, total, offset: q.offset, limit: q.limit, hasMore: q.offset + items.length < total }
  }

  async create(user: UserRow, input: CreateTaskRequest) {
    const values = await this.values(input)
    const id = await this.taskRepo.insert({ ...values, createdBy: user.id })
    await this.history?.record(user, 'task', id, 'created')
    if (input.notify ?? true) {
      await this.notifier?.notifyGroup(values.groupId, user.id, {
        kind: 'task_created',
        title: `Nova tarefa: ${values.title}`,
        body: values.dueAt ? `Prazo: ${formatWhen(values.dueAt)}` : null,
        link: '/tarefas',
        email: input.sendEmail ?? false,
      })
    }
    return { id }
  }

  async update(user: UserRow, id: string, input: CreateTaskRequest) {
    const before = await this.requireTask(id)
    const after = await this.values(input)
    await this.taskRepo.update(id, after)
    if (this.history) {
      await this.history.recordUpdate(user, 'task', id, await this.history.describeTask(before), await this.history.describeTask(after))
    }

    const fields = changedFields(snapshot(before), snapshot(after))
    if (fields.includes('data')) {
      await this.notifier?.resetReminders('task', id)
    }
    // Edição sem mudança real não gera aviso, mesmo com a caixa marcada.
    if (input.notify && fields.length > 0) {
      await this.notifier?.notifyGroups([before.groupId, after.groupId], user.id, {
        kind: 'task_updated',
        title: `Alteração: Tarefa — ${after.title}`,
        body: changeSummary(fields, {
          dateLabel: 'prazo',
          before: before.dueAt ? formatWhen(before.dueAt) : null,
          after: after.dueAt ? formatWhen(after.dueAt) : null,
        }),
        link: '/tarefas',
        email: input.sendEmail ?? false,
      })
    }
    return { id }
  }

  async delete(user: UserRow, id: string) {
    await this.requireTask(id)
    await this.taskRepo.softDelete(id)
    await this.history?.record(user, 'task', id, 'deleted')
    return { deleted: true }
  }

  async restore(user: UserRow, id: string) {
    const task = await this.taskRepo.byIdAny(id)
    if (!task) {
      throw new AppError('NOT_FOUND', 'Tarefa não encontrada.')
    }
    assertRestorable(task.deletedAt)
    await this.taskRepo.restore(id)
    await this.history?.record(user, 'task', id, 'restored')
    return { restored: true }
  }

  async setDone(user: UserRow, id: string, done: boolean) {
    const task = await this.requireTask(id)
    if (!canSeeGroup(user.role, await userScope(this.catalogRepo, user), task.groupId)) {
      throw new AppError('FORBIDDEN', 'Esta tarefa não é da sua turma.')
    }
    await this.taskRepo.setDone(id, user.id, done)
    return { done }
  }

  private async requireTask(id: string) {
    const task = await this.taskRepo.byId(id)
    if (!task) {
      throw new AppError('NOT_FOUND', 'Tarefa não encontrada.')
    }
    return task
  }

  /** Tarefa passada numa aula herda disciplina e turma da aula, se não vierem explícitas. */
  private async values(input: CreateTaskRequest) {
    let disciplineId = input.disciplineId ?? null
    let groupId = input.groupId ?? null
    if (input.slotId || input.sessionDate) {
      if (!input.slotId || !input.sessionDate) {
        throw new AppError('VALIDATION', 'Informe a aula e a data juntas.', [{ field: 'session_date', message: 'obrigatória com slot_id' }])
      }
      const slot = await this.sessionManager.requireOccurrence(input.slotId, input.sessionDate)
      disciplineId ??= slot.disciplineId
      groupId ??= slot.groupId
    }
    if (disciplineId && !(await this.catalogRepo.disciplineExists(disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    if (groupId && !(await this.catalogRepo.groupExists(groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'group_id', message: 'não existe' }])
    }
    return {
      title: input.title,
      description: input.description ?? null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      disciplineId,
      groupId,
      slotId: input.slotId ?? null,
      sessionDate: input.sessionDate ?? null,
    }
  }
}

function snapshot(t: { title: string; description: string | null; dueAt: Date | null; disciplineId: string | null; groupId: string | null }) {
  return { title: t.title, description: t.description, at: t.dueAt, disciplineId: t.disciplineId, groupId: t.groupId }
}
