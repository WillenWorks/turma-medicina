import { canModerate, type CommentResponse, type Role } from '@turma/shared'
import type { CommentTargetInput } from '@turma/shared/schemas'
import { canDeleteComment, canEditComment, parseSessionTarget } from '../lib/comment-rules'
import { AppError } from '../lib/errors'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultCommentRepository } from '../repositories/comment-repository'
import type { DefaultEventRepository } from '../repositories/event-repository'
import type { DefaultTaskRepository } from '../repositories/task-repository'
import type { UserRow } from '../repositories/types'
import { canSeeGroup } from '../lib/scope-rules'
import { userScope } from './scope'
import type { SessionManager } from './session-manager'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class CommentManager {
  constructor(
    private readonly commentRepo: DefaultCommentRepository,
    private readonly taskRepo: DefaultTaskRepository,
    private readonly eventRepo: DefaultEventRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly sessionManager: SessionManager,
  ) {}

  async list(user: UserRow, target: CommentTargetInput): Promise<CommentResponse[]> {
    const key = await this.assertVisible(user, target)
    const rows = await this.commentRepo.list(target.targetType, key)
    const moderator = canModerate(user.role)
    return rows.map((r) => ({
      id: r.id,
      body: r.body,
      author: { id: r.authorId, name: r.authorName, role: r.authorRole as Role },
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      mine: r.authorId === user.id,
      canDelete: canDeleteComment({ authorId: r.authorId, userId: user.id, isModerator: moderator }),
    }))
  }

  async create(user: UserRow, target: CommentTargetInput, body: string) {
    const key = await this.assertVisible(user, target)
    const id = await this.commentRepo.insert({ targetType: target.targetType, targetId: key, userId: user.id, body })
    await this.notify(target.targetType, key)
    return { id }
  }

  async update(user: UserRow, id: string, body: string) {
    const comment = await this.requireComment(id)
    if (!canEditComment({ authorId: comment.userId, userId: user.id })) {
      throw new AppError('FORBIDDEN', 'Só quem escreveu pode editar o comentário.')
    }
    await this.commentRepo.updateBody(id, body)
    await this.notify(comment.targetType, comment.targetId)
    return { id }
  }

  async delete(user: UserRow, id: string) {
    const comment = await this.requireComment(id)
    if (!canDeleteComment({ authorId: comment.userId, userId: user.id, isModerator: canModerate(user.role) })) {
      throw new AppError('FORBIDDEN', 'Você não pode apagar este comentário.')
    }
    await this.commentRepo.softDelete(id, user.id)
    await this.notify(comment.targetType, comment.targetId)
    return { deleted: true }
  }

  /** Confere se o usuário enxerga o alvo e devolve a chave normalizada. */
  private async assertVisible(user: UserRow, target: CommentTargetInput): Promise<string> {
    if (target.targetType === 'session') {
      const parsed = parseSessionTarget(target.targetId)
      if (!parsed) {
        throw new AppError('VALIDATION', 'Aula inválida.', [{ field: 'target_id', message: 'use slot_id:AAAA-MM-DD' }])
      }
      await this.sessionManager.requireOccurrence(parsed.slotId, parsed.date)
      return `${parsed.slotId}:${parsed.date}`
    }

    if (!UUID.test(target.targetId)) {
      throw new AppError('VALIDATION', 'Alvo inválido.', [{ field: 'target_id', message: 'uuid inválido' }])
    }
    const id = target.targetId.toLowerCase()
    const groupId = target.targetType === 'task' ? await this.taskGroup(id) : await this.eventGroup(id)
    if (!canSeeGroup(user.role, await userScope(this.catalogRepo, user), groupId)) {
      throw new AppError('FORBIDDEN', 'Isto não é da sua turma.')
    }
    return id
  }

  private async taskGroup(id: string) {
    const task = await this.taskRepo.byId(id)
    if (!task) {
      throw new AppError('NOT_FOUND', 'Tarefa não encontrada.')
    }
    return task.groupId
  }

  private async eventGroup(id: string) {
    const event = await this.eventRepo.ownership(id)
    // Compromisso pessoal não tem conversa — e não revelamos que ele existe.
    if (!event || event.visibility !== 'turma') {
      throw new AppError('NOT_FOUND', 'Evento não encontrado.')
    }
    return event.groupId
  }

  private async requireComment(id: string) {
    const comment = await this.commentRepo.byId(id)
    if (!comment) {
      throw new AppError('NOT_FOUND', 'Comentário não encontrado.')
    }
    return comment
  }

  private async notify(targetType: string, key: string) {
    const occurrence = targetType === 'session' ? parseSessionTarget(key) : null
    if (occurrence) {
      await this.sessionManager.notifyOccurrence(occurrence.slotId, occurrence.date)
    }
  }
}
