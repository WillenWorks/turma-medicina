import {
  APP_TIMEZONE,
  canPublish,
  DEFAULT_MAX_GROUP_SIZE,
  isoWeekday,
  localToUtc,
  SLOT_KIND_LABELS,
  wearItemsOverride,
  type SessionDetailResponse,
  type SessionStatus,
  type SlotKind,
  type StudentOption,
} from '@turma/shared'
import type { CreateWorkGroupRequest, SessionWearItemsRequest, UpdateSessionRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { formatWhen, type NotificationManager } from './notification-manager'
import type { SessionEvents } from '../lib/realtime'
import { todayLocal } from '../lib/today'
import {
  canCreateGroup,
  canEditGroup,
  canRemoveMember,
  nextGroupName,
  planMembers,
  type MemberPlan,
  type RejectReason,
} from '../lib/work-group-rules'
import type { DefaultAgendaRepository } from '../repositories/agenda-repository'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultRoomRepository } from '../repositories/room-repository'
import type { DefaultScheduleRepository } from '../repositories/schedule-repository'
import type { UserRow } from '../repositories/types'
import { MembershipConflictError, type DefaultWorkGroupRepository } from '../repositories/work-group-repository'

const REJECT_MESSAGES: Record<RejectReason, string> = {
  not_in_session: 'não participa desta aula',
  in_other_group: 'já está em outro grupo',
  group_full: 'o grupo atingiu o tamanho máximo',
}

const CONFLICT_MESSAGE = 'Alguém entrou num grupo no mesmo instante. A lista foi atualizada — confira e tente de novo.'

interface RosterEntry {
  nome: string
  subgroupCode: string | null
  groupIds: Set<string>
}

export interface GroupChangeResult {
  groupId: string
  rejected: { studentId: string; nome: string; reason: string }[]
}

export class SessionManager {
  constructor(
    private readonly agendaRepo: DefaultAgendaRepository,
    private readonly scheduleRepo: DefaultScheduleRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly roomRepo: DefaultRoomRepository,
    private readonly workGroupRepo: DefaultWorkGroupRepository,
    private readonly events: SessionEvents,
    private readonly notifier?: NotificationManager,
  ) {}

  private occurrenceLabel(ctx: Awaited<ReturnType<SessionManager['context']>>, date: string) {
    const title = ctx.slot.disciplineName ?? SLOT_KIND_LABELS[ctx.slot.kind as SlotKind] ?? 'Aula'
    return { title, when: formatWhen(localToUtc(date, ctx.startTime, APP_TIMEZONE)), link: `/aula?slot=${ctx.slot.id}&data=${date}` }
  }

  /** Avisa quem está com a aula aberta (ex.: comentário novo). */
  async notifyOccurrence(slotId: string, date: string): Promise<void> {
    this.events.notify(await this.scheduleRepo.ensureSession(slotId, date))
  }

  subscribe(sessionId: string, listener: () => void) {
    return this.events.subscribe(sessionId, listener)
  }

  /** Id da ocorrência para o canal em tempo real (cria a linha se preciso). */
  async sessionIdFor(slotId: string, date: string): Promise<string> {
    await this.requireOccurrence(slotId, date)
    return this.scheduleRepo.ensureSession(slotId, date)
  }

  async detail(user: UserRow, slotId: string, date: string): Promise<SessionDetailResponse> {
    const ctx = await this.context(slotId, date)
    const publisher = canPublish(user.role)
    const myStudentId = user.studentId
    const groupOfStudent = ctx.takenBy
    const myGroupId = myStudentId ? (groupOfStudent.get(myStudentId) ?? null) : null

    const students: StudentOption[] = [...ctx.eligible].map((id) => {
      const r = ctx.roster.get(id)
      return { id, nome: r?.nome ?? '?', subgroupCode: r?.subgroupCode ?? null, workGroupId: groupOfStudent.get(id) ?? null }
    })

    const groups = ctx.groups.map((g) => ({
      id: g.id,
      name: g.name,
      createdBy: g.createdBy,
      members: ctx.members
        .filter((m) => m.groupId === g.id)
        .map((m) => ({ studentId: m.studentId, nome: ctx.roster.get(m.studentId)?.nome ?? '?', subgroupCode: ctx.roster.get(m.studentId)?.subgroupCode ?? null })),
    }))

    let lastGroup: SessionDetailResponse['lastGroup'] = null
    if (myStudentId && ctx.slot.disciplineId) {
      const last = await this.workGroupRepo.lastGroupOfStudent(myStudentId, ctx.slot.disciplineId, ctx.session?.id ?? null)
      if (last) {
        const members = await this.workGroupRepo.membersOfGroup(last.groupId)
        lastGroup = {
          groupId: last.groupId,
          sessionDate: last.sessionDate,
          members: members.map((m) => ({ studentId: m.studentId, nome: ctx.roster.get(m.studentId)?.nome ?? '?' })),
        }
      }
    }

    return {
      slotId,
      sessionDate: date,
      sessionId: ctx.session?.id ?? null,
      disciplineId: ctx.slot.disciplineId,
      title: ctx.slot.disciplineName ?? SLOT_KIND_LABELS[ctx.slot.kind as SlotKind] ?? 'Aula',
      kind: ctx.slot.kind as SlotKind,
      status: (ctx.session?.status ?? 'normal') as SessionStatus,
      startsAt: localToUtc(date, ctx.startTime, APP_TIMEZONE).toISOString(),
      endsAt: localToUtc(date, ctx.endTime, APP_TIMEZONE).toISOString(),
      startTime: ctx.startTime.slice(0, 5),
      endTime: ctx.endTime.slice(0, 5),
      professorId: ctx.slot.professorId,
      professorName: ctx.slot.professorName,
      roomName: ctx.roomName,
      notes: ctx.session?.notes ?? ctx.slot.notes,
      wearItems: ctx.session?.wearItems ?? ctx.slot.wearItems,
      wearItemsOverridden: Boolean(ctx.session?.wearItems),
      audience: ctx.audience,
      audienceOverridden: Boolean(ctx.session?.audienceGroupId),
      maxGroupSize: ctx.maxSize,
      students,
      groups,
      myStudentId,
      myGroupId,
      canManageSession: publisher,
      canEditGroups: publisher || !ctx.past,
      lastGroup,
    }
  }

  async updateSession(user: UserRow, input: UpdateSessionRequest) {
    const ctx = await this.context(input.slotId, input.date)
    if (input.audienceGroupId && !(await this.catalogRepo.groupExists(input.audienceGroupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'audience_group_id', message: 'não existe' }])
    }
    const sessionId = ctx.session?.id ?? (await this.scheduleRepo.ensureSession(input.slotId, input.date))
    // undefined = não mexe; null = volta ao que diz a grade.
    const audienceGroupId =
      input.audienceGroupId === undefined ? undefined : input.audienceGroupId === (ctx.slot.groupId ?? ctx.periodId) ? null : input.audienceGroupId
    await this.scheduleRepo.updateSession(sessionId, {
      status: input.status,
      startTime: input.startTime,
      endTime: input.endTime,
      audienceGroupId,
      roomId: input.roomName === undefined ? undefined : input.roomName ? await this.roomRepo.findOrCreate(input.roomName) : null,
      notes: input.notes,
      maxGroupSize: input.maxGroupSize,
      updatedBy: user.id,
    })
    this.events.notify(sessionId)

    const label = this.occurrenceLabel(await this.context(input.slotId, input.date), input.date)
    const wasCancelled = ctx.session?.status === 'cancelada'
    const audience = input.audienceGroupId ?? ctx.audience.id
    if (input.status === 'cancelada' && !wasCancelled) {
      await this.notifier?.notifyGroup(audience, user.id, { kind: 'session_changed', title: `Aula cancelada: ${label.title}`, body: label.when, link: label.link, email: true })
    } else if (input.status === 'normal' && wasCancelled) {
      await this.notifier?.notifyGroup(audience, user.id, { kind: 'session_changed', title: `Aula mantida: ${label.title}`, body: label.when, link: label.link, email: true })
    } else if (input.startTime !== undefined || input.endTime !== undefined || input.roomName !== undefined || input.audienceGroupId !== undefined) {
      await this.notifier?.notifyGroup(audience, user.id, { kind: 'session_changed', title: `Aula alterada: ${label.title}`, body: `${label.when} — confira horário, sala e turma.`, link: label.link })
    }
    return { sessionId }
  }

  /** Roupa branca, touca e máscara (spec 0033). Vale também para aula passada e não gera aviso. */
  async setWearItems(user: UserRow, input: SessionWearItemsRequest) {
    const slot = await this.requireOccurrence(input.slotId, input.date)
    const sessionId = await this.scheduleRepo.ensureSession(input.slotId, input.date)
    if (input.scope === 'slot') {
      await this.scheduleRepo.setSlotWearItems(input.slotId, input.wearItems, input.date)
    } else {
      await this.scheduleRepo.updateSession(sessionId, { wearItems: wearItemsOverride(input.wearItems, slot.wearItems), updatedBy: user.id })
    }
    this.events.notify(sessionId)
    return { sessionId }
  }

  async createGroup(user: UserRow, input: CreateWorkGroupRequest): Promise<GroupChangeResult> {
    const ctx = await this.context(input.slotId, input.date)
    this.assertNotCancelled(ctx.session?.status)
    const denied = canCreateGroup({
      isPublisher: canPublish(user.role),
      myStudentId: user.studentId,
      requested: input.studentIds,
      sessionPast: ctx.past,
    })
    if (denied === 'session_past') {
      throw new AppError('FORBIDDEN', 'Esta aula já passou; os grupos ficam como registro.')
    }
    if (denied === 'must_include_self') {
      throw new AppError('FORBIDDEN', 'Inclua você mesmo no grupo que está criando.')
    }

    const plan = planMembers({ requested: input.studentIds, eligible: ctx.eligible, takenBy: ctx.takenBy, targetGroupId: null, currentSize: 0, maxSize: ctx.maxSize })
    if (user.studentId && input.studentIds.includes(user.studentId) && !plan.accepted.includes(user.studentId) && !canPublish(user.role)) {
      throw new AppError('CONFLICT', 'Você já está em um grupo nesta aula. Saia dele antes de criar outro.')
    }
    if (plan.accepted.length === 0) {
      throw new AppError('CONFLICT', this.describeRejections(plan, ctx.roster) || 'Nenhum dos alunos escolhidos está livre.')
    }

    const sessionId = ctx.session?.id ?? (await this.scheduleRepo.ensureSession(input.slotId, input.date))
    const name = input.name?.trim() || nextGroupName(ctx.groups.map((g) => g.name))
    const groupId = await this.guardConflict(() => this.workGroupRepo.create({ sessionId, name, createdBy: user.id, studentIds: plan.accepted }))
    this.events.notify(sessionId)
    await this.notifyAdded(user, plan.accepted, name, ctx, input.date)
    return { groupId, rejected: this.rejectedWithNames(plan, ctx.roster) }
  }

  async addMembers(user: UserRow, groupId: string, studentIds: string[]): Promise<GroupChangeResult> {
    const { group, ctx } = await this.groupContext(groupId)
    this.assertNotCancelled(ctx.session?.status)
    const isMember = Boolean(user.studentId && ctx.takenBy.get(user.studentId) === groupId)
    if (!canEditGroup({ isPublisher: canPublish(user.role), isMember, sessionPast: ctx.past })) {
      throw new AppError('FORBIDDEN', 'Só quem é do grupo pode adicionar colegas.')
    }
    const currentSize = ctx.members.filter((m) => m.groupId === groupId).length
    const plan = planMembers({ requested: studentIds, eligible: ctx.eligible, takenBy: ctx.takenBy, targetGroupId: groupId, currentSize, maxSize: ctx.maxSize })
    if (plan.accepted.length === 0) {
      throw new AppError('CONFLICT', this.describeRejections(plan, ctx.roster) || 'Esses alunos já estão no grupo.')
    }
    await this.guardConflict(() => this.workGroupRepo.addMembers(groupId, group.sessionId, plan.accepted, user.id))
    this.events.notify(group.sessionId)
    const session = await this.scheduleRepo.sessionById(group.sessionId)
    if (session) {
      await this.notifyAdded(user, plan.accepted, group.name, ctx, session.sessionDate)
    }
    return { groupId, rejected: this.rejectedWithNames(plan, ctx.roster) }
  }

  private async notifyAdded(actor: UserRow, studentIds: string[], groupName: string, ctx: Awaited<ReturnType<SessionManager['context']>>, date: string) {
    const label = this.occurrenceLabel(ctx, date)
    await this.notifier?.notifyStudents(studentIds, actor.id, {
      kind: 'group_added',
      title: `${actor.name.split(' ')[0]} te colocou no ${groupName}`,
      body: `${label.title} — ${label.when}`,
      link: label.link,
    })
  }

  async removeMember(user: UserRow, groupId: string, studentId: string) {
    const { group, ctx } = await this.groupContext(groupId)
    if (ctx.takenBy.get(studentId) !== groupId) {
      throw new AppError('NOT_FOUND', 'Esse aluno não está neste grupo.')
    }
    const isMember = Boolean(user.studentId && ctx.takenBy.get(user.studentId) === groupId)
    const allowed = canRemoveMember({ isPublisher: canPublish(user.role), isMember, isSelf: studentId === user.studentId, sessionPast: ctx.past })
    if (!allowed) {
      throw new AppError('FORBIDDEN', 'Você não pode alterar este grupo.')
    }
    await this.workGroupRepo.removeMember(groupId, studentId)
    this.events.notify(group.sessionId)
    return { removed: true }
  }

  /** "Recriar aqui": leva um grupo de outra aula para esta, com quem estiver livre. */
  async copyGroup(user: UserRow, fromGroupId: string, slotId: string, date: string): Promise<GroupChangeResult> {
    const source = await this.workGroupRepo.groupById(fromGroupId)
    if (!source) {
      throw new AppError('NOT_FOUND', 'Grupo de origem não encontrado.')
    }
    const members = (await this.workGroupRepo.membersOfGroup(fromGroupId)).map((m) => m.studentId)
    if (!canPublish(user.role) && !(user.studentId && members.includes(user.studentId))) {
      throw new AppError('FORBIDDEN', 'Você só pode recriar grupos dos quais participou.')
    }
    // Quem recria vem primeiro: garante que a pessoa esteja no grupo mesmo se ele lotar.
    const ordered = user.studentId && members.includes(user.studentId) ? [user.studentId, ...members.filter((m) => m !== user.studentId)] : members
    return this.createGroup(user, { slotId, date, studentIds: ordered, name: null })
  }

  // ---------------------------------------------------------------------------

  private async groupContext(groupId: string) {
    const group = await this.workGroupRepo.groupById(groupId)
    if (!group) {
      throw new AppError('NOT_FOUND', 'Grupo não encontrado.')
    }
    const session = await this.scheduleRepo.sessionById(group.sessionId)
    if (!session) {
      throw new AppError('NOT_FOUND', 'Aula do grupo não encontrada.')
    }
    return { group, ctx: await this.context(session.slotId, session.sessionDate) }
  }

  /** A aula X acontece mesmo na data D? (dia da semana e validade da grade) */
  async requireOccurrence(slotId: string, date: string) {
    const slot = await this.agendaRepo.slotById(slotId)
    if (!slot || isoWeekday(date) !== slot.weekday || date < slot.validFrom || (slot.validUntil !== null && date > slot.validUntil)) {
      throw new AppError('NOT_FOUND', 'Esta aula não acontece nessa data.')
    }
    return slot
  }

  private async context(slotId: string, date: string) {
    const slot = await this.requireOccurrence(slotId, date)
    const term = await this.catalogRepo.currentTerm()
    if (!term) {
      throw new AppError('NOT_FOUND', 'Nenhum período letivo ativo.')
    }
    const [session, groupsOfTerm, rosterRows] = await Promise.all([
      this.scheduleRepo.sessionByKey(slotId, date),
      this.catalogRepo.groups(term.id),
      this.catalogRepo.activeStudentsWithGroups(term.id),
    ])

    const period = groupsOfTerm.find((g) => g.kind === 'periodo')
    if (!period) {
      throw new AppError('NOT_FOUND', 'Período sem turma-raiz cadastrada.')
    }
    const audienceId = session?.audienceGroupId ?? slot.groupId ?? period.id
    const audienceGroup = groupsOfTerm.find((g) => g.id === audienceId) ?? period

    const roster = new Map<string, RosterEntry>()
    for (const r of rosterRows) {
      const entry = roster.get(r.id) ?? { nome: r.nome, subgroupCode: null, groupIds: new Set<string>() }
      if (r.groupId) {
        entry.groupIds.add(r.groupId)
      }
      if (r.groupKind === 'subturma') {
        entry.subgroupCode = r.groupCode
      }
      roster.set(r.id, entry)
    }
    const eligible = new Set(
      [...roster].filter(([, r]) => audienceGroup.kind === 'periodo' || r.groupIds.has(audienceGroup.id)).map(([id]) => id),
    )

    const [groups, members] = session
      ? await Promise.all([this.workGroupRepo.groupsOfSession(session.id), this.workGroupRepo.membersOfSession(session.id)])
      : [[], []]

    const roomName = session?.roomId ? await this.roomName(slot.roomName, session.roomId) : slot.roomName

    return {
      slot,
      session,
      periodId: period.id,
      audience: { id: audienceGroup.id, code: audienceGroup.code, name: audienceGroup.kind === 'periodo' ? 'Todos (A e B)' : audienceGroup.name },
      startTime: session?.startTime ?? slot.startTime,
      endTime: session?.endTime ?? slot.endTime,
      roomName,
      maxSize: session?.maxGroupSize ?? DEFAULT_MAX_GROUP_SIZE,
      past: date < todayLocal(),
      roster,
      eligible,
      groups,
      members,
      takenBy: new Map(members.map((m) => [m.studentId, m.groupId])),
    }
  }

  private async roomName(fallback: string | null, roomId: string) {
    const overrides = await this.agendaRepo.roomNameById(roomId)
    return overrides ?? fallback
  }

  private assertNotCancelled(status: string | undefined) {
    if (status === 'cancelada') {
      throw new AppError('VALIDATION', 'Esta aula foi cancelada.')
    }
  }

  private async guardConflict<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn()
    } catch (err) {
      if (err instanceof MembershipConflictError) {
        throw new AppError('CONFLICT', CONFLICT_MESSAGE)
      }
      throw err
    }
  }

  private rejectedWithNames(plan: MemberPlan, roster: Map<string, RosterEntry>) {
    return plan.rejected.map((r) => ({ studentId: r.studentId, nome: roster.get(r.studentId)?.nome ?? '?', reason: REJECT_MESSAGES[r.reason] }))
  }

  private describeRejections(plan: MemberPlan, roster: Map<string, RosterEntry>) {
    return this.rejectedWithNames(plan, roster)
      .map((r) => `${r.nome}: ${r.reason}`)
      .join('; ')
  }
}
