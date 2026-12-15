import { runDirect, type JobRunner } from '../lib/jobs'
import {
  APP_TIMEZONE,
  canPublish,
  checkUpload,
  formatBytes,
  isImageMime,
  localDateInZone,
  uploadMimeType,
  wallStoragePathFor,
  type WallAttachmentItem,
  type DivisionItem,
  type WallPostItem,
  type WallReportItem,
  type WallResponse,
  type WallSpaceKind,
  type WallSpaceSummary,
  type WallsResponse,
} from '@turma/shared'
import { randomUUID } from 'node:crypto'
import type { CreateStudyGroupRequest, CreateWallPostRequest, ReportWallPostRequest, SaveDivisionRequest, WallAttachmentUploadRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import type { SessionEvents } from '../lib/realtime'
import {
  attachmentProblem,
  canPin,
  formatSpace,
  parseSpace,
  purgeDue,
  STUDY_GROUP_MAX_MEMBERS,
  studyGroupEnd,
  studyGroupIdleWarningDue,
  visibleAttachments,
  visiblePostBody,
  WALL_ATTACHMENT_LINK_SECONDS,
  WALL_ATTACHMENTS_QUOTA_BYTES,
  WALL_DELETED_PURGE_DAYS,
  WALL_PENDING_ATTACHMENT_HOURS,
  WALL_ENDED_PURGE_DAYS,
  type Space,
} from '../lib/wall-rules'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultDivisionRepository } from '../repositories/division-repository'
import type { UserRow } from '../repositories/types'
import type { DefaultWallRepository, StudyGroupRow, WallPostRow } from '../repositories/wall-repository'
import { DisabledFileStorage, type FileStorage } from '../services/file-storage'
import type { NotificationManager } from './notification-manager'

/** Versão do termo de uso + aviso de privacidade (nova versão = novo aceite). */
export const TERMS_VERSION = '2026-12-lgpd-anexos'

const DAY_MS = 86_400_000
const MAINTENANCE_INTERVAL_MS = 6 * 3_600_000
const POSTS_PER_MINUTE = 10

const wallChannel = (space: Space) => `wall:${formatSpace(space)}`
const firstName = (name: string) => {
  const first = name.trim().split(/\s+/)[0] ?? name
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase()
}
const wallLink = (space: Space) => `/grupos/mural?space=${formatSpace(space)}`

/** Mural dos grupos (spec 0018). Toda leitura confere a participação; a liderança só vê o que foi denunciado. */
export class WallManager {
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(
    private readonly repo: DefaultWallRepository,
    private readonly divisions: DefaultDivisionRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly notifications: NotificationManager,
    private readonly events: SessionEvents,
    /** Onde ficam os anexos (spec 0031); o mesmo armazenamento de Materiais. */
    public storage: FileStorage = new DisabledFileStorage(),
    private readonly log: { error: (obj: unknown, msg: string) => void; info: (msg: string) => void } = console,
  ) {}

  // ---- Leitura ----

  async spaces(user: UserRow, now = new Date()): Promise<WallsResponse> {
    const accepted = await this.repo.acceptedTerms(user.id, TERMS_VERSION)
    if (!user.studentId) return { termsVersion: TERMS_VERSION, acceptedTerms: accepted, spaces: [] }
    const [classes, studies, states] = await Promise.all([
      this.repo.classSpacesOfStudent(user.studentId),
      this.repo.studyGroupsOfStudent(user.studentId),
      this.repo.states(user.id),
    ])
    const classIds = classes.map((c) => c.id)
    const studyIds = studies.map((s) => s.id)
    const [classUnread, studyUnread, classLast, studyLast, classCounts, studyCounts] = await Promise.all([
      this.repo.unreadCounts(user.id, 'group', classIds),
      this.repo.unreadCounts(user.id, 'study', studyIds),
      this.repo.lastPostAt('group', classIds),
      this.repo.lastPostAt('study', studyIds),
      this.repo.memberCounts('group', classIds),
      this.repo.memberCounts('study', studyIds),
    ])
    const spaces: WallSpaceSummary[] = [
      ...classes.map((c) => {
        const space: Space = { type: 'group', id: c.id }
        return {
          space: formatSpace(space),
          kind: c.kind as WallSpaceKind,
          name: c.name,
          disciplineName: c.disciplineName,
          endsOn: null,
          ended: false,
          unread: classUnread.get(c.id) ?? 0,
          muted: states.get(`group:${c.id}`)?.muted ?? false,
          memberCount: classCounts.get(c.id) ?? 0,
          lastPostAt: classLast.get(c.id)?.toISOString() ?? null,
        }
      }),
      ...studies.map((s) => {
        const space: Space = { type: 'study', id: s.id }
        const last = studyLast.get(s.id) ?? null
        return {
          space: formatSpace(space),
          kind: 'estudo' as const,
          name: s.name,
          disciplineName: s.disciplineName,
          endsOn: s.endsOn,
          ended: studyGroupEnd(s, last, now).ended,
          unread: studyUnread.get(s.id) ?? 0,
          muted: states.get(`study:${s.id}`)?.muted ?? false,
          memberCount: studyCounts.get(s.id) ?? 0,
          lastPostAt: last?.toISOString() ?? null,
        }
      }),
    ]
    return { termsVersion: TERMS_VERSION, acceptedTerms: accepted, spaces }
  }

  async wall(user: UserRow, rawSpace: string, now = new Date()): Promise<WallResponse> {
    const ctx = await this.access(user, rawSpace, now)
    const [rows, members, states] = await Promise.all([this.repo.posts(ctx.space), this.members(ctx.space), this.repo.states(user.id)])
    const reported = await this.repo.reportedPostIds(user.id, rows.map((r) => r.id))
    const files = await this.attachmentItems(rows.map((r) => r.id))
    await this.repo.saveState(user.id, ctx.space, { lastReadAt: now })

    const toItem = (r: WallPostRow): WallPostItem => ({
      id: r.id,
      author: { id: r.userId, name: r.authorName },
      body: visiblePostBody(r, user.id),
      hidden: r.hiddenAt !== null,
      mine: r.userId === user.id,
      pinned: r.pinnedAt !== null,
      reportedByMe: reported.has(r.id),
      createdAt: r.createdAt.toISOString(),
      editedAt: r.editedAt?.toISOString() ?? null,
      attachments: visibleAttachments(r, user.id, files.get(r.id) ?? []),
      replies: [],
    })
    const top = rows.filter((r) => !r.parentId)
    const repliesOf = new Map<string, WallPostItem[]>()
    for (const r of rows) {
      if (r.parentId) repliesOf.set(r.parentId, [...(repliesOf.get(r.parentId) ?? []), toItem(r)])
    }
    const posts = top
      .map((r) => ({ ...toItem(r), replies: repliesOf.get(r.id) ?? [] }))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))

    const last = rows.length ? (rows.at(-1)?.createdAt ?? null) : null
    const summary: WallSpaceSummary = {
      space: formatSpace(ctx.space),
      kind: ctx.kind,
      name: ctx.name,
      disciplineName: ctx.disciplineName,
      endsOn: ctx.study?.endsOn ?? null,
      ended: ctx.ended,
      unread: 0,
      muted: states.get(`${ctx.space.type}:${ctx.space.id}`)?.muted ?? false,
      memberCount: members.length,
      lastPostAt: last?.toISOString() ?? null,
    }
    return {
      space: summary,
      readOnly: ctx.ended,
      posts,
      members,
      studyGroup: ctx.study
        ? { id: ctx.study.id, startsOn: ctx.study.startsOn, endsOn: ctx.study.endsOn, disciplineId: ctx.study.disciplineId, createdByName: ctx.study.createdByName ?? '' }
        : null,
    }
  }

  /** Canal de tempo real do mural (só para membros). */
  async subscribe(user: UserRow, rawSpace: string, listener: () => void): Promise<() => void> {
    const ctx = await this.access(user, rawSpace)
    return this.events.subscribe(wallChannel(ctx.space), listener)
  }

  // ---- Postagens ----

  async createPost(user: UserRow, input: CreateWallPostRequest, now = new Date()): Promise<{ id: string }> {
    const ctx = await this.access(user, input.space, now)
    this.writable(ctx)
    if ((await this.repo.postsSince(user.id, new Date(now.getTime() - 60_000))) >= POSTS_PER_MINUTE) {
      throw new AppError('RATE_LIMITED', 'Muitas postagens seguidas. Espere um minuto.')
    }
    let parentAuthor: string | null = null
    if (input.parentId) {
      const parent = await this.repo.post(input.parentId)
      if (!parent || parent.spaceType !== ctx.space.type || parent.spaceId !== ctx.space.id) throw new AppError('NOT_FOUND', 'Postagem não encontrada.')
      if (parent.parentId) throw new AppError('VALIDATION', 'Responda a postagem principal.')
      parentAuthor = parent.userId
    }
    const attachmentIds = input.attachmentIds ?? []
    if (attachmentIds.length) {
      const problem = attachmentProblem(attachmentIds, await this.repo.attachmentsByIds(attachmentIds), user.id, ctx.space)
      if (problem) throw new AppError('VALIDATION', problem, [{ field: 'attachment_ids', message: problem }])
    }
    const id = await this.repo.insertPost({ space: ctx.space, parentId: input.parentId ?? null, userId: user.id, body: input.body ?? '' })
    await this.repo.linkAttachments(attachmentIds, id)
    this.changed(ctx.space)

    const who = firstName(user.name)
    if (parentAuthor && parentAuthor !== user.id) {
      const target = await this.repo.userIdsOfStudents((await this.members(ctx.space)).map((m) => m.studentId))
      const studentId = target.find((t) => t.userId === parentAuthor)?.studentId
      if (studentId) {
        await this.notifications.notifyStudents([studentId], user.id, { kind: 'wall_reply', title: `${who} respondeu sua postagem em ${ctx.name}`, link: wallLink(ctx.space) })
      }
    } else if (!input.parentId) {
      await this.notifyMembers(ctx.space, user.id, { kind: 'wall_post', title: `${who} postou no mural de ${ctx.name}`, link: wallLink(ctx.space) })
    }
    return { id }
  }

  /**
   * Link de envio de um anexo (spec 0031): confere participação, grupo aberto, tipo, tamanho e espaço livre.
   * O anexo fica pendente até entrar numa postagem; se não entrar em 1 dia, a rotina apaga.
   */
  async attachmentUploadUrl(user: UserRow, input: WallAttachmentUploadRequest, now = new Date()) {
    const ctx = await this.access(user, input.space, now)
    this.writable(ctx)
    if (!this.storage.enabled) throw new AppError('CONFLICT', 'O envio de arquivos está desligado neste site.')
    const problem = checkUpload({ name: input.fileName, size: input.sizeBytes, type: input.mimeType })
    if (problem) throw new AppError('VALIDATION', problem, [{ field: 'file_name', message: problem }])
    const used = await this.repo.attachmentsUsage()
    if (used + input.sizeBytes > WALL_ATTACHMENTS_QUOTA_BYTES) {
      throw new AppError('CONFLICT', `O espaço para anexos do mural acabou (${formatBytes(used)} usados). Avise a liderança.`)
    }
    const mimeType = uploadMimeType({ name: input.fileName, type: input.mimeType }) ?? 'application/octet-stream'
    const storagePath = wallStoragePathFor(randomUUID(), input.fileName)
    const target = await this.storage.uploadTarget(storagePath, mimeType)
    const id = await this.repo.insertAttachment({
      space: ctx.space,
      userId: user.id,
      storagePath,
      fileName: input.fileName.slice(0, 255),
      mimeType,
      sizeBytes: input.sizeBytes,
    })
    return { id, url: target.url, headers: target.headers, mimeType }
  }

  async updatePost(user: UserRow, id: string, body: string): Promise<void> {
    const { post, ctx } = await this.ownPost(user, id)
    this.writable(ctx)
    await this.repo.updatePostBody(post.id, body)
    this.changed(ctx.space)
  }

  /** O autor apaga quando quiser (mesmo com o grupo encerrado); respostas vão junto. */
  async deletePost(user: UserRow, id: string): Promise<void> {
    const { post, ctx } = await this.ownPost(user, id)
    await this.repo.softDeletePost(post.id, user.id)
    this.changed(ctx.space)
  }

  async pin(user: UserRow, id: string, pinned: boolean): Promise<void> {
    const post = await this.repo.post(id)
    if (!post) throw new AppError('NOT_FOUND', 'Postagem não encontrada.')
    const ctx = await this.access(user, formatSpace({ type: post.spaceType as Space['type'], id: post.spaceId }))
    this.writable(ctx)
    if (post.parentId) throw new AppError('VALIDATION', 'Só postagens principais podem ser fixadas.')
    if (pinned === (post.pinnedAt !== null)) return
    if (pinned && !canPin(await this.repo.pinnedCount(ctx.space))) throw new AppError('CONFLICT', 'Já há 3 postagens fixadas. Desafixe uma antes.')
    await this.repo.setPinned(id, pinned)
    this.changed(ctx.space)
  }

  /** Denúncia oculta o item na hora para todos; a liderança decide depois. */
  async report(user: UserRow, id: string, input: ReportWallPostRequest): Promise<void> {
    const post = await this.repo.post(id)
    if (!post) throw new AppError('NOT_FOUND', 'Postagem não encontrada.')
    const ctx = await this.access(user, formatSpace({ type: post.spaceType as Space['type'], id: post.spaceId }))
    if (post.userId === user.id) throw new AppError('VALIDATION', 'Para tirar sua postagem do ar, apague-a.')
    const created = await this.repo.insertReport({ postId: id, reporterId: user.id, reason: input.reason, note: input.note?.trim() || null })
    if (!created) return
    const wasHidden = post.hiddenAt !== null
    if (!wasHidden) await this.repo.setHidden(id, true)
    this.changed(ctx.space)
    if (!wasHidden) {
      await this.notifyUser(post.userId, user.id, {
        kind: 'wall_moderation',
        title: `Sua postagem em ${ctx.name} foi ocultada para revisão`,
        body: 'Alguém do grupo denunciou. A liderança vai revisar e restaurar ou remover.',
        link: wallLink(ctx.space),
      })
      await this.notifications.notifyLeadership(user.id, { kind: 'wall_moderation', title: 'Nova denúncia no mural', link: '/admin/denuncias' })
    }
  }

  async setMuted(user: UserRow, rawSpace: string, muted: boolean): Promise<void> {
    const ctx = await this.access(user, rawSpace)
    await this.repo.saveState(user.id, ctx.space, { muted })
  }

  async acceptTerms(user: UserRow, version: string): Promise<void> {
    if (version !== TERMS_VERSION) throw new AppError('CONFLICT', 'O termo mudou. Recarregue a página.')
    await this.repo.acceptTerms(user.id, version)
  }

  // ---- Grupos de estudo ----

  /** Colegas ativos, para escolher quem entra no grupo. */
  async classmates(): Promise<{ studentId: string; name: string }[]> {
    return (await this.repo.activeStudents()).map((s) => ({ studentId: s.studentId, name: s.nome }))
  }

  async createStudyGroup(user: UserRow, input: CreateStudyGroupRequest, now = new Date()): Promise<{ space: string }> {
    const studentId = this.studentOf(user)
    await this.requireTerms(user)
    const today = localDateInZone(now, APP_TIMEZONE)
    if (input.endsOn && input.endsOn < today) throw new AppError('VALIDATION', 'A data de fim já passou.')
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) throw new AppError('VALIDATION', 'Disciplina não encontrada.')
    const wanted = [...new Set([studentId, ...input.studentIds])]
    const valid = await this.repo.activeStudentIds(wanted)
    if (!valid.includes(studentId)) throw new AppError('FORBIDDEN', 'Sua matrícula não está ativa.')
    if (valid.length > STUDY_GROUP_MAX_MEMBERS) throw new AppError('VALIDATION', `No máximo ${STUDY_GROUP_MAX_MEMBERS} pessoas por grupo.`)
    const id = await this.repo.createStudyGroup({
      name: input.name,
      disciplineId: input.disciplineId ?? null,
      startsOn: today,
      endsOn: input.endsOn,
      createdBy: user.id,
      studentIds: valid,
    })
    const space: Space = { type: 'study', id }
    await this.notifyAdded(space, input.name, user, valid.filter((s) => s !== studentId))
    return { space: formatSpace(space) }
  }

  async updateStudyGroup(user: UserRow, id: string, input: { name: string; endsOn: string | null }, now = new Date()): Promise<void> {
    const ctx = await this.studyAccess(user, id, now)
    this.writable(ctx)
    if (input.endsOn && input.endsOn < localDateInZone(now, APP_TIMEZONE)) throw new AppError('VALIDATION', 'A data de fim já passou.')
    await this.repo.updateStudyGroup(id, { name: input.name, endsOn: input.endsOn })
    this.changed(ctx.space)
  }

  async addStudyGroupMembers(user: UserRow, id: string, studentIds: string[], now = new Date()): Promise<void> {
    const ctx = await this.studyAccess(user, id, now)
    this.writable(ctx)
    const current = await this.repo.studyGroupMembers(id)
    const valid = (await this.repo.activeStudentIds(studentIds)).filter((s) => !current.some((m) => m.studentId === s))
    if (current.length + valid.length > STUDY_GROUP_MAX_MEMBERS) throw new AppError('VALIDATION', `No máximo ${STUDY_GROUP_MAX_MEMBERS} pessoas por grupo.`)
    const added = await this.repo.addStudyGroupMembers(id, valid, user.id)
    this.changed(ctx.space)
    await this.notifyAdded(ctx.space, ctx.name, user, added)
  }

  async leaveStudyGroup(user: UserRow, id: string): Promise<void> {
    const ctx = await this.studyAccess(user, id)
    await this.repo.removeStudyGroupMember(id, this.studentOf(user))
    this.changed(ctx.space)
  }

  async closeStudyGroup(user: UserRow, id: string, now = new Date()): Promise<void> {
    const ctx = await this.studyAccess(user, id, now)
    if (ctx.ended) return
    await this.repo.updateStudyGroup(id, { closedAt: now })
    this.changed(ctx.space)
  }

  // ---- Moderação (liderança) ----

  async reports(user: UserRow): Promise<WallReportItem[]> {
    this.requireLeadership(user)
    const rows = await this.repo.openReports()
    const byPost = new Map<string, typeof rows>()
    for (const r of rows) byPost.set(r.postId, [...(byPost.get(r.postId) ?? []), r])
    const names = new Map<string, string>()
    const files = await this.attachmentItems([...byPost.keys()])
    const items: WallReportItem[] = []
    for (const [postId, list] of byPost) {
      const first = list[0]
      if (!first) continue
      const key = `${first.spaceType}:${first.spaceId}`
      if (!names.has(key)) names.set(key, await this.repo.spaceName({ type: first.spaceType as Space['type'], id: first.spaceId }))
      items.push({
        id: first.id,
        postId,
        spaceName: names.get(key) ?? '',
        authorName: first.authorName,
        body: first.body,
        attachments: files.get(postId) ?? [],
        reason: [...new Set(list.map((r) => r.reason))].join(', '),
        note: list.map((r) => r.note).filter(Boolean).join(' · ') || null,
        reporterCount: list.length,
        reportedAt: first.createdAt.toISOString(),
      })
    }
    return items
  }

  async resolveReport(user: UserRow, reportId: string, action: 'restaurar' | 'remover'): Promise<void> {
    this.requireLeadership(user)
    const report = await this.repo.reportById(reportId)
    if (!report || report.resolvedAt) throw new AppError('NOT_FOUND', 'Denúncia já resolvida.')
    const post = await this.repo.post(report.postId)
    if (!post) throw new AppError('NOT_FOUND', 'A postagem já foi apagada.')
    const space: Space = { type: post.spaceType as Space['type'], id: post.spaceId }
    const name = await this.repo.spaceName(space)
    if (action === 'restaurar') {
      await this.repo.setHidden(post.id, false)
      await this.repo.resolveReports(post.id, 'restaurado', user.id)
    } else {
      await this.repo.softDeletePost(post.id, user.id)
      await this.repo.resolveReports(post.id, 'removido', user.id)
    }
    this.changed(space)
    await this.notifyUser(post.userId, null, {
      kind: 'wall_moderation',
      title: action === 'restaurar' ? `Sua postagem em ${name} foi revisada e voltou ao mural` : `Sua postagem em ${name} foi removida pela liderança`,
      link: wallLink(space),
    })
  }

  // ---- Divisões (liderança) ----

  async listDivisions(user: UserRow): Promise<DivisionItem[]> {
    this.requireLeadership(user)
    const term = await this.catalogRepo.currentTerm()
    if (!term) return []
    const list = await this.divisions.list(term.id)
    const members = await this.divisions.members(list.map((d) => d.id))
    return list.map((d) => ({
      ...d,
      students: members.filter((m) => m.groupId === d.id).map((m) => ({ studentId: m.studentId, name: m.nome })),
    }))
  }

  async saveDivision(user: UserRow, id: string | null, input: SaveDivisionRequest): Promise<{ id: string }> {
    this.requireLeadership(user)
    const term = await this.catalogRepo.currentTerm()
    if (!term) throw new AppError('CONFLICT', 'Nenhum período letivo ativo.')
    if (id && !(await this.divisions.byId(id))) throw new AppError('NOT_FOUND', 'Divisão não encontrada.')
    if (await this.divisions.codeTaken(term.id, input.code, id)) throw new AppError('CONFLICT', `Já existe uma turma com o código ${input.code}.`)
    if (input.disciplineId && !(await this.catalogRepo.disciplineExists(input.disciplineId))) throw new AppError('VALIDATION', 'Disciplina não encontrada.')
    const studentIds = await this.repo.activeStudentIds([...new Set(input.studentIds)])
    const fields = { code: input.code, name: input.name, disciplineId: input.disciplineId ?? null, studentIds }
    if (id) {
      await this.divisions.update(id, fields)
      return { id }
    }
    const parentId = (await this.catalogRepo.groups(term.id)).find((g) => g.kind === 'periodo')?.id ?? null
    return { id: await this.divisions.create({ termId: term.id, parentId, ...fields }) }
  }

  async deleteDivision(user: UserRow, id: string): Promise<void> {
    this.requireLeadership(user)
    if (!(await this.divisions.byId(id))) throw new AppError('NOT_FOUND', 'Divisão não encontrada.')
    await this.divisions.delete(id)
    // O mural da divisão some junto (LGPD: sem dono, não fica guardado).
    await this.removeFiles(await this.repo.purgeSpace({ type: 'group', id }))
  }

  // ---- Rotina: avisos de fim e exclusão definitiva ----

  /** `run` executa cada rodada (na API: uma vez por turma, no contexto dela — spec 0022). */
  start(run: JobRunner = runDirect): void {
    this.timer = setInterval(() => void run(() => this.runMaintenance()), MAINTENANCE_INTERVAL_MS)
    this.timer.unref()
    void run(() => this.runMaintenance())
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
  }

  async runMaintenance(now = new Date()): Promise<{ purgedPosts: number; purgedGroups: number; warned: number }> {
    if (this.running) return { purgedPosts: 0, purgedGroups: 0, warned: 0 }
    this.running = true
    try {
      const purged = await this.repo.purgeDeletedPosts(new Date(now.getTime() - WALL_DELETED_PURGE_DAYS * DAY_MS))
      const purgedPosts = purged.count
      await this.removeFiles(purged.paths)
      await this.removeFiles(await this.repo.purgePendingAttachments(new Date(now.getTime() - WALL_PENDING_ATTACHMENT_HOURS * 3_600_000)))
      let purgedGroups = 0
      let warned = 0
      const groups = await this.repo.allStudyGroups()
      const last = await this.repo.lastPostAt('study', groups.map((g) => g.id))
      for (const g of groups) {
        const lastPost = last.get(g.id) ?? null
        const end = studyGroupEnd(g, lastPost, now)
        if (end.ended && end.endedAt && purgeDue('ended', end.endedAt, now)) {
          await this.removeFiles(await this.repo.purgeSpace({ type: 'study', id: g.id }))
          purgedGroups++
        } else if (studyGroupIdleWarningDue(g, lastPost, now)) {
          await this.repo.updateStudyGroup(g.id, { idleWarnedAt: now })
          await this.notifyMembers({ type: 'study', id: g.id }, null, {
            kind: 'wall_group',
            title: `O grupo ${g.name} encerra em 7 dias sem postagens`,
            body: 'Poste algo ou defina uma data de fim para mantê-lo aberto.',
            link: wallLink({ type: 'study', id: g.id }),
          })
          warned++
        }
      }
      const cutoff = localDateInZone(new Date(now.getTime() - WALL_ENDED_PURGE_DAYS * DAY_MS), APP_TIMEZONE)
      for (const id of await this.repo.classSpacesOfTermsEndedBefore(cutoff)) {
        await this.removeFiles(await this.repo.purgeSpace({ type: 'group', id }))
        purgedGroups++
      }
      if (purgedPosts || purgedGroups || warned) this.log.info(`mural: ${purgedPosts} postagens e ${purgedGroups} murais excluídos; ${warned} avisos de fim`)
      return { purgedPosts, purgedGroups, warned }
    } catch (err) {
      this.log.error({ err }, 'falha na rotina do mural')
      return { purgedPosts: 0, purgedGroups: 0, warned: 0 }
    } finally {
      this.running = false
    }
  }

  // ---- Apoio ----

  /** Anexos por postagem, com link assinado e temporário. */
  private async attachmentItems(postIds: string[]): Promise<Map<string, WallAttachmentItem[]>> {
    const out = new Map<string, WallAttachmentItem[]>()
    const rows = await this.repo.attachmentsOfPosts(postIds)
    if (!rows.length || !this.storage.enabled) return out
    const items = await Promise.all(
      rows.map(async (a) => ({
        postId: a.postId!,
        item: {
          id: a.id,
          name: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
          image: isImageMime(a.mimeType),
          url: await this.storage.downloadUrl(a.storagePath, WALL_ATTACHMENT_LINK_SECONDS),
        },
      })),
    )
    for (const { postId, item } of items) out.set(postId, [...(out.get(postId) ?? []), item])
    return out
  }

  /** Apaga arquivos do armazenamento; falha num arquivo não interrompe a rotina. */
  private async removeFiles(paths: string[]): Promise<void> {
    for (const path of paths) {
      try {
        await this.storage.remove(path)
      } catch (err) {
        this.log.error({ err, path }, 'falha ao apagar anexo do mural')
      }
    }
  }

  private studentOf(user: UserRow): string {
    if (!user.studentId) throw new AppError('FORBIDDEN', 'O mural é só para alunos com matrícula vinculada.')
    return user.studentId
  }

  private requireLeadership(user: UserRow): void {
    if (!canPublish(user.role)) throw new AppError('FORBIDDEN', 'Só a liderança da turma pode fazer isso.')
  }

  private async requireTerms(user: UserRow): Promise<void> {
    if (!(await this.repo.acceptedTerms(user.id, TERMS_VERSION))) throw new AppError('FORBIDDEN', 'Aceite o termo de uso do mural para continuar.')
  }

  /** Confere participação (e aceite do termo) e devolve o contexto do espaço. */
  private async access(user: UserRow, rawSpace: string, now = new Date()) {
    const space = parseSpace(rawSpace)
    if (!space) throw new AppError('VALIDATION', 'Mural inválido.')
    const studentId = this.studentOf(user)
    if (!(await this.repo.isMember(space, studentId))) throw new AppError('NOT_FOUND', 'Mural não encontrado.')
    await this.requireTerms(user)
    if (space.type === 'group') {
      const g = await this.repo.classGroup(space.id)
      if (!g) throw new AppError('NOT_FOUND', 'Mural não encontrado.')
      return { space, kind: g.kind as WallSpaceKind, name: g.name, disciplineName: g.disciplineName, ended: false, study: null as StudyGroupRow | null }
    }
    const study = await this.repo.studyGroup(space.id)
    if (!study) throw new AppError('NOT_FOUND', 'Mural não encontrado.')
    const last = (await this.repo.lastPostAt('study', [study.id])).get(study.id) ?? null
    return { space, kind: 'estudo' as WallSpaceKind, name: study.name, disciplineName: study.disciplineName, ended: studyGroupEnd(study, last, now).ended, study }
  }

  private async studyAccess(user: UserRow, id: string, now = new Date()) {
    return this.access(user, formatSpace({ type: 'study', id }), now)
  }

  private writable(ctx: { ended: boolean }): void {
    if (ctx.ended) throw new AppError('CONFLICT', 'Este grupo foi encerrado: o mural agora é só leitura.')
  }

  private async ownPost(user: UserRow, id: string) {
    const post = await this.repo.post(id)
    if (!post || post.userId !== user.id) throw new AppError('NOT_FOUND', 'Postagem não encontrada.')
    const ctx = await this.access(user, formatSpace({ type: post.spaceType as Space['type'], id: post.spaceId }))
    return { post, ctx }
  }

  private async members(space: Space) {
    const rows = space.type === 'group' ? await this.repo.classGroupMembers(space.id) : await this.repo.studyGroupMembers(space.id)
    return rows.map((r) => ({ studentId: r.studentId, name: r.nome }))
  }

  private changed(space: Space): void {
    this.events.notify(wallChannel(space))
  }

  /** Membros do espaço, menos quem silenciou e quem fez a ação. O texto da postagem nunca vai no aviso. */
  private async notifyMembers(space: Space, excludeUserId: string | null, input: Parameters<NotificationManager['notifyStudents']>[2]) {
    const [members, muted] = await Promise.all([this.members(space), this.repo.mutedUserIds(space)])
    const users = await this.repo.userIdsOfStudents(members.map((m) => m.studentId))
    const targets = users.filter((u) => !muted.has(u.userId) && u.userId !== excludeUserId).map((u) => u.studentId)
    if (targets.length) await this.notifications.notifyStudents(targets, excludeUserId, input)
  }

  private async notifyUser(userId: string, excludeUserId: string | null, input: Parameters<NotificationManager['notifyStudents']>[2]) {
    const [author] = await this.repo.userIdsOfStudentsByUser([userId])
    if (author) await this.notifications.notifyStudents([author.studentId], excludeUserId, input)
  }

  private async notifyAdded(space: Space, name: string, by: UserRow, studentIds: string[]) {
    if (studentIds.length === 0) return
    await this.notifications.notifyStudents(studentIds, by.id, { kind: 'wall_group', title: `${firstName(by.name)} adicionou você ao grupo ${name}`, link: wallLink(space) })
  }
}
