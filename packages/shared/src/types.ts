import type { EventType, GroupKind, SessionStatus, SlotKind, Visibility } from './academic'
import type { MaterialCategory } from './materials'
import type { Preferences } from './preferences'
import type { Role } from './roles'
import type { WearItem } from './wear-items'
import type { ProfessorTitle } from './professors'

/** `needs_password` (spec 0017) vem antes de tudo: sem senha criada, nada além de criá-la. */
export type AuthStatus = 'active' | 'needs_password' | 'needs_claim' | 'pending_approval'

export interface MeResponse {
  status: AuthStatus
  /** Já criou senha (spec 0017) — muda o texto de "Crie sua senha" para "Crie uma senha nova". */
  hasPassword: boolean
  user: {
    id: string
    email: string
    name: string
    avatarUrl: string | null
    role: Role
    preferences: Preferences
  }
  student: {
    id: string
    nome: string
    groups: { id: string; code: string; kind: GroupKind }[]
  } | null
}

export interface GroupResponse {
  id: string
  parentId: string | null
  code: string
  name: string
  kind: GroupKind
  members: { nome: string; role: Role }[]
}

export interface DisciplineResponse {
  id: string
  code: string
  name: string
  shortName: string
  color: string
  professors: { id: string; name: string; groupCode: string | null }[]
}

export interface AgendaItem {
  id: string
  source: 'slot' | 'event'
  title: string
  type: EventType | SlotKind
  startsAt: string
  endsAt: string | null
  allDay: boolean
  disciplineId: string | null
  disciplineShortName: string | null
  color: string | null
  groupId: string | null
  groupCode: string | null
  roomName: string | null
  professorName: string | null
  visibility: Visibility
  description: string | null
  /** Só para aulas da grade: identificam a ocorrência (aula X na data D). */
  slotId: string | null
  sessionDate: string | null
  status: SessionStatus
  /** null = não informado; [] = não precisa de nada. */
  wearItems: WearItem[] | null
}

export interface StudentOption {
  id: string
  nome: string
  subgroupCode: string | null
  /** Grupo em que o aluno já está nesta aula (null = livre). */
  workGroupId: string | null
}

export interface WorkGroupResponse {
  id: string
  name: string
  createdBy: string
  members: { studentId: string; nome: string; subgroupCode: string | null }[]
}

export interface SessionDetailResponse {
  slotId: string
  sessionDate: string
  sessionId: string | null
  disciplineId: string | null
  title: string
  kind: SlotKind
  status: SessionStatus
  startsAt: string
  endsAt: string
  startTime: string
  endTime: string
  professorId: string | null
  professorName: string | null
  roomName: string | null
  notes: string | null
  /** O que vale neste dia (grade ou ajuste do dia). */
  wearItems: WearItem[] | null
  wearItemsOverridden: boolean
  /** Público efetivo (grade ou exceção). */
  audience: { id: string; code: string; name: string }
  audienceOverridden: boolean
  maxGroupSize: number
  students: StudentOption[]
  groups: WorkGroupResponse[]
  myStudentId: string | null
  myGroupId: string | null
  canManageSession: boolean
  canEditGroups: boolean
  /** Último grupo do usuário nesta disciplina, para recriar na aula atual. */
  lastGroup: { groupId: string; sessionDate: string; members: { studentId: string; nome: string }[] } | null
}

export interface ScheduleSlotResponse {
  id: string
  weekday: number
  startTime: string
  endTime: string
  kind: SlotKind
  validFrom: string
  validUntil: string | null
  notes: string | null
  disciplineId: string | null
  disciplineName: string | null
  color: string | null
  groupId: string | null
  groupCode: string | null
  professorId: string | null
  professorName: string | null
  roomName: string | null
  wearItems: WearItem[] | null
}

export interface ProfessorResponse {
  id: string
  name: string
  title: ProfessorTitle
  /** E-mails de contato (pode ter mais de um). */
  emails: string[]
  /** Só dígitos, com DDI (ex.: 5549999991234), ou null. */
  whatsapp: string | null
  disciplines: ProfessorDisciplineLink[]
}

export interface ProfessorDisciplineLink {
  disciplineId: string
  disciplineName: string
  shortName: string
  color: string
  /** null = a disciplina toda; senão só aquela turma/subturma. */
  groupId: string | null
  groupCode: string | null
}

export type MaterialKind = 'drive_file' | 'drive_folder' | 'link' | 'file'

export interface MaterialResponse {
  id: string
  title: string
  /** Link externo; nulo para arquivo enviado (abre por /materials/open?id=). */
  url: string | null
  kind: MaterialKind
  category: MaterialCategory
  fileName: string | null
  sizeBytes: number | null
  mimeType: string | null
  disciplineId: string | null
  slotId: string | null
  sessionDate: string | null
  taskId: string | null
  createdAt: string
}

export interface TaskResponse {
  id: string
  title: string
  description: string | null
  dueAt: string | null
  disciplineId: string | null
  disciplineShortName: string | null
  color: string | null
  groupId: string | null
  groupCode: string | null
  slotId: string | null
  sessionDate: string | null
  done: boolean
  completedCount: number
  audienceCount: number
  commentCount: number
  materials: MaterialResponse[]
}

export interface ClassLogResponse {
  id: string
  slotId: string | null
  classDate: string
  disciplineId: string
  summary: string
  updatedByName: string | null
  updatedAt: string
}

/** Diário, pendências e materiais de uma aula específica. */
export interface SessionNotesResponse {
  log: ClassLogResponse | null
  tasks: TaskResponse[]
  materials: MaterialResponse[]
}

export interface DisciplineDetailResponse extends DisciplineResponse {
  logs: ClassLogResponse[]
  tasks: TaskResponse[]
  materials: MaterialResponse[]
}

export interface PaginationData<T> {
  items: T[]
  total: number
  offset: number
  limit: number
  hasMore: boolean
}

export interface AccessRequestResponse {
  id: string
  createdAt: string
  reason: 'name_mismatch' | 'already_linked'
  user: { id: string; name: string; email: string }
  informedCodigo: string | null
  /** Aluno do relatório com a matrícula informada (se existir). */
  student: { id: string; nome: string; linkedToName: string | null } | null
}

export interface AdminUserResponse {
  id: string
  name: string
  email: string
  role: Role
  lastLoginAt: string | null
  student: { id: string; nome: string; codigo: string } | null
}

export interface RosterStudentResponse {
  id: string
  codigo: string
  nome: string
  subgroupCode: string | null
  situacao: string
  linkedUser: { id: string; email: string } | null
  /** Papel efetivo: o da conta, ou o atribuído à matrícula se ainda não entrou. */
  role: Role
}

export const COMMENT_TARGETS = ['task', 'session', 'event'] as const
export type CommentTarget = (typeof COMMENT_TARGETS)[number]

export interface CommentResponse {
  id: string
  body: string
  author: { id: string; name: string; role: Role }
  createdAt: string
  editedAt: string | null
  mine: boolean
  canDelete: boolean
}

export interface CalendarLinkResponse {
  url: string
}

export const NOTIFICATION_KINDS = ['announcement', 'event_created', 'event_updated', 'task_created', 'task_updated', 'session_changed', 'group_added', 'reminder_event', 'reminder_task', 'wall_post', 'wall_reply', 'wall_moderation', 'wall_group'] as const
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number]

export interface NotificationResponse {
  id: string
  kind: NotificationKind
  title: string
  body: string | null
  link: string | null
  read: boolean
  createdAt: string
}

/** GET /search (spec 0010): resultados agrupados por tipo, até 20 de cada. */
export interface SearchResponse {
  query: string
  events: { id: string; title: string; type: EventType; startsAt: string; allDay: boolean; disciplineShortName: string | null; color: string | null }[]
  tasks: { id: string; title: string; dueAt: string | null; disciplineShortName: string | null; color: string | null }[]
  materials: {
    id: string
    title: string
    url: string | null
    kind: MaterialKind
    category: MaterialCategory
    fileName: string | null
    disciplineId: string | null
    disciplineShortName: string | null
    createdAt: string
  }[]
  disciplines: { id: string; name: string; shortName: string; code: string; color: string }[]
  professors: { id: string; name: string }[]
}

export const HISTORY_ENTITY_TYPES = ['event', 'task', 'material'] as const
export type HistoryEntityType = (typeof HISTORY_ENTITY_TYPES)[number]
export type HistoryAction = 'created' | 'updated' | 'deleted' | 'restored'

/** GET /history (spec 0011): quem mudou o quê, do mais recente ao mais antigo. */
export interface HistoryEntry {
  id: string
  action: HistoryAction
  userName: string
  createdAt: string
  changes: { field: string; before: string | null; after: string | null }[]
}

/** Push (spec 0013). */
export interface PushConfigResponse {
  enabled: boolean
  publicKey: string
}

export interface PushDeviceResponse {
  id: string
  deviceName: string
  createdAt: string
  lastSuccessAt: string | null
}

/** Revisão sugerida para hoje (spec 0016). */
export interface ReviewItem {
  disciplineId: string
  disciplineShortName: string
  color: string | null
  classDate: string
  step: import('./preferences').ReviewStep
  dueDate: string
  overdue: boolean
  /** Começo do diário daquela aula, se houver. */
  summary: string | null
  /** Primeira aula do dia (link "Ver aula"). */
  slotId: string
}

export interface ReviewsTodayResponse {
  items: ReviewItem[]
  more: number
}

// ---- Mural dos grupos (spec 0018) ----

/** Espaço do mural: `g:<id>` = turma/subturma/divisão; `s:<id>` = grupo de estudo. */
export type WallSpaceKind = 'turma' | 'subturma' | 'divisao' | 'estudo'

export interface WallSpaceSummary {
  space: string
  kind: WallSpaceKind
  name: string
  disciplineName: string | null
  endsOn: string | null
  ended: boolean
  unread: number
  muted: boolean
  memberCount: number
  lastPostAt: string | null
}

export interface WallsResponse {
  termsVersion: string
  acceptedTerms: boolean
  spaces: WallSpaceSummary[]
}

export interface WallPostItem {
  id: string
  author: { id: string; name: string }
  /** null quando oculta para revisão (e a pessoa não é a autora). */
  body: string | null
  hidden: boolean
  mine: boolean
  pinned: boolean
  reportedByMe: boolean
  createdAt: string
  editedAt: string | null
  /** Vazio quando a postagem está oculta para revisão (e a pessoa não é a autora). */
  attachments: WallAttachmentItem[]
  replies: WallPostItem[]
}

/** Anexo do mural (spec 0031). `url` é um link assinado e temporário (2 h), só para membros do grupo. */
export interface WallAttachmentItem {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  image: boolean
  url: string
}

export interface WallMember {
  studentId: string
  name: string
}

export interface WallResponse {
  space: WallSpaceSummary
  readOnly: boolean
  posts: WallPostItem[]
  members: WallMember[]
  /** Grupo de estudo: o que os membros podem mudar. */
  studyGroup: { id: string; startsOn: string; endsOn: string | null; disciplineId: string | null; createdByName: string } | null
}

export interface WallReportItem {
  id: string
  postId: string
  spaceName: string
  authorName: string
  body: string
  attachments: WallAttachmentItem[]
  reason: string
  note: string | null
  reporterCount: number
  reportedAt: string
}

export interface DivisionItem {
  id: string
  code: string
  name: string
  disciplineId: string | null
  students: WallMember[]
}
