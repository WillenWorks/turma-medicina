import { canPublish, type ClassLogResponse, type DisciplineDetailResponse, type SessionNotesResponse } from '@turma/shared'
import type { CreateMaterialRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { parseMaterialUrl } from '../lib/material-url'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultClassLogRepository } from '../repositories/class-log-repository'
import type { DefaultMaterialRepository } from '../repositories/material-repository'
import type { DefaultTaskRepository } from '../repositories/task-repository'
import type { UserRow } from '../repositories/types'
import { userScope } from './scope'
import type { SessionManager } from './session-manager'
import { toMaterialResponse, type TaskManager } from './task-manager'

const LOGS_PER_DISCIPLINE = 60
const TASKS_PER_PAGE = 100

type LogRow = NonNullable<Awaited<ReturnType<DefaultClassLogRepository['byOccurrence']>>>

const toLog = (r: LogRow): ClassLogResponse => ({ ...r, updatedAt: new Date(r.updatedAt).toISOString() })

/** Diário de aula, materiais e a visão consolidada de uma disciplina. */
export class NotesManager {
  constructor(
    private readonly logRepo: DefaultClassLogRepository,
    private readonly materialRepo: DefaultMaterialRepository,
    private readonly taskRepo: DefaultTaskRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly sessionManager: SessionManager,
    private readonly taskManager: TaskManager,
  ) {}

  async sessionNotes(user: UserRow, slotId: string, date: string): Promise<SessionNotesResponse> {
    await this.sessionManager.requireOccurrence(slotId, date)
    const occurrence = { slotId, date }
    const [log, tasks, materials] = await Promise.all([
      this.logRepo.byOccurrence(slotId, date),
      this.taskManager.query({ userId: user.id, scope: null, filter: 'todas', occurrence, offset: 0, limit: TASKS_PER_PAGE }),
      this.materialRepo.list({ occurrence }),
    ])
    return { log: log ? toLog(log) : null, tasks: tasks.items, materials: materials.map(toMaterialResponse) }
  }

  async upsertLog(user: UserRow, slotId: string, date: string, summary: string) {
    const slot = await this.sessionManager.requireOccurrence(slotId, date)
    if (!slot.disciplineId) {
      throw new AppError('VALIDATION', 'Área Verde não tem diário de aula.')
    }
    await this.logRepo.upsert({ slotId, date, disciplineId: slot.disciplineId, groupId: slot.groupId, summary, userId: user.id })
    return { saved: true }
  }

  async disciplineDetail(user: UserRow, id: string): Promise<DisciplineDetailResponse> {
    const discipline = (await this.catalogRepo.disciplineDetail(id)) ?? null
    if (!discipline) {
      throw new AppError('NOT_FOUND', 'Disciplina não encontrada.')
    }
    // Quem publica vê as tarefas de todas as turmas para poder gerenciá-las.
    const scope = canPublish(user.role) ? null : await userScope(this.catalogRepo, user)
    const [logs, tasks, materials] = await Promise.all([
      this.logRepo.byDiscipline(id, LOGS_PER_DISCIPLINE),
      this.taskManager.query({ userId: user.id, scope, filter: 'todas', disciplineId: id, offset: 0, limit: TASKS_PER_PAGE }),
      this.materialRepo.list({ disciplineId: id }),
    ])
    return { ...discipline, logs: logs.map(toLog), tasks: tasks.items, materials: materials.map(toMaterialResponse) }
  }

  async createMaterial(user: UserRow, input: CreateMaterialRequest) {
    let disciplineId = input.disciplineId ?? null
    if (input.slotId && input.sessionDate) {
      const slot = await this.sessionManager.requireOccurrence(input.slotId, input.sessionDate)
      disciplineId ??= slot.disciplineId
    }
    if (input.taskId) {
      const task = await this.taskRepo.byId(input.taskId)
      if (!task) {
        throw new AppError('VALIDATION', 'Tarefa não encontrada.', [{ field: 'task_id', message: 'não existe' }])
      }
      disciplineId ??= task.disciplineId
    }
    if (disciplineId && !(await this.catalogRepo.disciplineExists(disciplineId))) {
      throw new AppError('VALIDATION', 'Disciplina não encontrada.', [{ field: 'discipline_id', message: 'não existe' }])
    }
    const parsed = parseMaterialUrl(input.url)
    const id = await this.materialRepo.insert({
      title: input.title,
      url: input.url,
      kind: parsed.kind,
      driveFileId: parsed.driveFileId,
      disciplineId,
      slotId: input.slotId ?? null,
      sessionDate: input.sessionDate ?? null,
      taskId: input.taskId ?? null,
      createdBy: user.id,
    })
    return { id }
  }

  async deleteMaterial(id: string) {
    if (!(await this.materialRepo.byId(id))) {
      throw new AppError('NOT_FOUND', 'Material não encontrado.')
    }
    await this.materialRepo.softDelete(id)
    return { deleted: true }
  }
}
