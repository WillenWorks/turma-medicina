import { canPublish, type ClassLogResponse, type DisciplineDetailResponse, type SessionNotesResponse } from '@turma/shared'
import { AppError } from '../lib/errors'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultClassLogRepository } from '../repositories/class-log-repository'
import type { DefaultMaterialRepository } from '../repositories/material-repository'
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
}
