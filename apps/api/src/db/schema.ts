// Espelha migrations/*.sql — a migração SQL é a fonte de verdade.
import { bigint, boolean, date, integer, jsonb, pgTable, text, time, timestamp, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' })

const base = {
  id: uuid('id').primaryKey().defaultRandom(),
  createdAt: tz('created_at').notNull().defaultNow(),
  updatedAt: tz('updated_at'),
  deletedAt: tz('deleted_at'),
}

/** Dado da turma (spec 0022). DEFAULT provisório = turma 1, até todas as escritas passarem cohort_id. */
const tenant = {
  cohortId: uuid('cohort_id').notNull().default(sql`'00000000-0000-4000-8000-000000000001'::uuid`),
}

export const organizations = pgTable('organizations', {
  ...base,
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  kind: text('kind').notNull().default('turma'),
  status: text('status').notNull().default('active'),
})

export const cohorts = pgTable('cohorts', {
  ...base,
  organizationId: uuid('organization_id').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  course: text('course').notNull().default('medicina'),
  emailDomain: text('email_domain'),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  status: text('status').notNull().default('active'),
  settings: jsonb('settings').$type<Record<string, unknown>>().notNull().default({}),
})

/** Pedido de turma nova (spec 0023). Global: ainda não tem turma. */
export const cohortRequests = pgTable('cohort_requests', {
  ...base,
  email: text('email').notNull(),
  name: text('name').notNull(),
  institution: text('institution').notNull(),
  course: text('course').notNull(),
  cohortName: text('cohort_name').notNull(),
  slug: text('slug').notNull(),
  termLabel: text('term_label').notNull(),
  termStartsOn: date('term_starts_on').notNull(),
  groups: jsonb('groups').$type<string[]>().notNull().default([]),
  status: text('status').notNull().default('unverified'),
  codeHash: text('code_hash'),
  codeExpiresAt: tz('code_expires_at'),
  codeAttempts: integer('code_attempts').notNull().default(0),
  verifiedAt: tz('verified_at'),
  decidedBy: text('decided_by'),
  decidedAt: tz('decided_at'),
  rejectReason: text('reject_reason'),
  cohortId: uuid('cohort_id'),
})

/** Convite por link da turma (spec 0025). */
export const cohortInvites = pgTable('cohort_invites', {
  ...base,
  ...tenant,
  tokenHash: text('token_hash').notNull(),
  label: text('label').notNull().default(''),
  createdBy: uuid('created_by'),
  expiresAt: tz('expires_at').notNull(),
  maxUses: integer('max_uses').notNull().default(200),
  uses: integer('uses').notNull().default(0),
  revokedAt: tz('revoked_at'),
})

/** Registro das ações de administração (spec 0029). */
export const adminAudit = pgTable('admin_audit', {
  ...base,
  ...tenant,
  actorId: uuid('actor_id').notNull(),
  action: text('action').notNull(),
  targetId: uuid('target_id'),
  status: integer('status').notNull(),
})

/** Uso diário (spec 0030): um registro por conta por dia de uso. */
export const userActivityDays = pgTable('user_activity_days', {
  ...base,
  ...tenant,
  userId: uuid('user_id').notNull(),
  day: date('day').notNull(),
})

export const terms = pgTable('terms', {
  ...base,
  ...tenant,
  label: text('label').notNull(),
  periodNumber: integer('period_number').notNull(),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on'),
  isCurrent: boolean('is_current').notNull().default(false),
})

export const classGroups = pgTable('class_groups', {
  ...base,
  ...tenant,
  termId: uuid('term_id').notNull(),
  parentId: uuid('parent_id'),
  code: text('code').notNull(),
  externalCode: text('external_code'),
  name: text('name').notNull(),
  kind: text('kind').notNull(),
  sortOrder: integer('sort_order').notNull().default(0),
  /** Divisão (spec 0018) ligada a uma disciplina, ex.: Inglês — Avançado. */
  disciplineId: uuid('discipline_id'),
})

export const students = pgTable('students', {
  ...base,
  ...tenant,
  codigo: text('codigo').notNull(),
  nome: text('nome').notNull(),
  nomeNormalizado: text('nome_normalizado').notNull(),
  situacao: text('situacao').notNull().default('CURSANDO'),
  linkedUserId: uuid('linked_user_id'),
  linkedAt: tz('linked_at'),
  grantedRole: text('granted_role'),
})

export const studentGroups = pgTable('student_groups', {
  ...base,
  ...tenant,
  studentId: uuid('student_id').notNull(),
  groupId: uuid('group_id').notNull(),
})

export const users = pgTable('users', {
  ...base,
  ...tenant,
  email: text('email').notNull(),
  googleSub: text('google_sub'),
  name: text('name').notNull(),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('aluno'),
  studentId: uuid('student_id'),
  lastLoginAt: tz('last_login_at'),
  calendarTokenHash: text('calendar_token_hash'),
  /** Antigo liga/desliga de e-mail (até a 0012); migrado para preferences.notifications na 0015. Não usar. */
  notifyEmail: boolean('notify_email').notNull().default(true),
  preferences: jsonb('preferences').$type<Record<string, unknown>>().notNull().default({}),
  lastDigestOn: text('last_digest_on'),
})

export const sessions = pgTable('sessions', {
  ...base,
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: tz('expires_at').notNull(),
  userAgent: text('user_agent'),
  /** Aberta pelo código de "Esqueci a senha": só serve para criar a senha nova (spec 0017). */
  requiresPassword: boolean('requires_password').notNull().default(false),
})

export const accessRequests = pgTable('access_requests', {
  ...base,
  ...tenant,
  userId: uuid('user_id').notNull(),
  informedCodigo: text('informed_codigo'),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'),
  reviewedBy: uuid('reviewed_by'),
  reviewedAt: tz('reviewed_at'),
})

export const professors = pgTable('professors', {
  ...base,
  ...tenant,
  name: text('name').notNull(),
  title: text('title').notNull().default('professor'),
  emails: text('emails').array().notNull().default(sql`'{}'::text[]`),
  whatsapp: text('whatsapp'),
  updatedBy: uuid('updated_by'),
})

export const rooms = pgTable('rooms', {
  ...base,
  ...tenant,
  name: text('name').notNull(),
  building: text('building'),
  notes: text('notes'),
})

export const disciplines = pgTable('disciplines', {
  ...base,
  ...tenant,
  termId: uuid('term_id').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  color: text('color').notNull(),
})

export const disciplineProfessors = pgTable('discipline_professors', {
  ...base,
  ...tenant,
  disciplineId: uuid('discipline_id').notNull(),
  professorId: uuid('professor_id').notNull(),
  groupId: uuid('group_id'),
  updatedBy: uuid('updated_by'),
})

export const scheduleSlots = pgTable('schedule_slots', {
  ...base,
  ...tenant,
  termId: uuid('term_id').notNull(),
  disciplineId: uuid('discipline_id'),
  groupId: uuid('group_id'),
  professorId: uuid('professor_id'),
  roomId: uuid('room_id'),
  kind: text('kind').notNull().default('teorica'),
  weekday: integer('weekday').notNull(),
  startTime: time('start_time').notNull(),
  endTime: time('end_time').notNull(),
  validFrom: date('valid_from').notNull(),
  validUntil: date('valid_until'),
  notes: text('notes'),
  source: text('source'),
})

export const events = pgTable('events', {
  ...base,
  ...tenant,
  type: text('type').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  startsAt: tz('starts_at').notNull(),
  endsAt: tz('ends_at'),
  allDay: boolean('all_day').notNull().default(false),
  disciplineId: uuid('discipline_id'),
  groupId: uuid('group_id'),
  roomId: uuid('room_id'),
  visibility: text('visibility').notNull().default('turma'),
  ownerUserId: uuid('owner_user_id'),
  createdBy: uuid('created_by').notNull(),
})

export const tasks = pgTable('tasks', {
  ...base,
  ...tenant,
  title: text('title').notNull(),
  description: text('description'),
  dueAt: tz('due_at'),
  disciplineId: uuid('discipline_id'),
  groupId: uuid('group_id'),
  createdBy: uuid('created_by').notNull(),
  slotId: uuid('slot_id'),
  sessionDate: date('session_date'),
})

export const taskCompletions = pgTable('task_completions', {
  ...base,
  ...tenant,
  taskId: uuid('task_id').notNull(),
  userId: uuid('user_id').notNull(),
  completedAt: tz('completed_at').notNull().defaultNow(),
})

export const classLogs = pgTable('class_logs', {
  ...base,
  ...tenant,
  disciplineId: uuid('discipline_id').notNull(),
  groupId: uuid('group_id'),
  classDate: date('class_date').notNull(),
  summary: text('summary').notNull(),
  createdBy: uuid('created_by').notNull(),
  slotId: uuid('slot_id'),
  updatedBy: uuid('updated_by'),
})

export const classSessions = pgTable('class_sessions', {
  ...base,
  ...tenant,
  slotId: uuid('slot_id').notNull(),
  sessionDate: date('session_date').notNull(),
  status: text('status').notNull().default('normal'),
  startTime: time('start_time'),
  endTime: time('end_time'),
  audienceGroupId: uuid('audience_group_id'),
  roomId: uuid('room_id'),
  notes: text('notes'),
  maxGroupSize: integer('max_group_size'),
  updatedBy: uuid('updated_by'),
})

export const workGroups = pgTable('work_groups', {
  ...base,
  ...tenant,
  sessionId: uuid('session_id').notNull(),
  name: text('name').notNull(),
  createdBy: uuid('created_by').notNull(),
})

export const workGroupMembers = pgTable('work_group_members', {
  ...base,
  ...tenant,
  workGroupId: uuid('work_group_id').notNull(),
  sessionId: uuid('session_id').notNull(),
  studentId: uuid('student_id').notNull(),
  addedBy: uuid('added_by').notNull(),
})

export const materials = pgTable('materials', {
  ...base,
  ...tenant,
  title: text('title').notNull(),
  url: text('url'),
  kind: text('kind').notNull(),
  driveFileId: text('drive_file_id'),
  disciplineId: uuid('discipline_id'),
  slotId: uuid('slot_id'),
  sessionDate: date('session_date'),
  taskId: uuid('task_id'),
  createdBy: uuid('created_by').notNull(),
  category: text('category').notNull().default('outros'),
  storagePath: text('storage_path'),
  fileName: text('file_name'),
  sizeBytes: bigint('size_bytes', { mode: 'number' }),
  mimeType: text('mime_type'),
  filePurgedAt: tz('file_purged_at'),
})

export const comments = pgTable('comments', {
  ...base,
  ...tenant,
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  userId: uuid('user_id').notNull(),
  body: text('body').notNull(),
  editedAt: tz('edited_at'),
  deletedBy: uuid('deleted_by'),
})

export const emailLoginCodes = pgTable('email_login_codes', {
  ...base,
  email: text('email').notNull(),
  codeHash: text('code_hash').notNull(),
  expiresAt: tz('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  consumedAt: tz('consumed_at'),
})

export const notifications = pgTable('notifications', {
  ...base,
  ...tenant,
  userId: uuid('user_id').notNull(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  body: text('body'),
  link: text('link'),
  dedupeKey: text('dedupe_key'),
  readAt: tz('read_at'),
  emailStatus: text('email_status').notNull().default('skipped'),
  emailAttempts: integer('email_attempts').notNull().default(0),
  emailSentAt: tz('email_sent_at'),
  pushStatus: text('push_status').notNull().default('skipped'),
  pushAfter: tz('push_after'),
  pushAttempts: integer('push_attempts').notNull().default(0),
})

export const pushSubscriptions = pgTable('push_subscriptions', {
  ...base,
  userId: uuid('user_id').notNull(),
  endpoint: text('endpoint').notNull(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  deviceName: text('device_name').notNull(),
  lastSuccessAt: tz('last_success_at'),
  failureCount: integer('failure_count').notNull().default(0),
})

export const announcements = pgTable('announcements', {
  ...base,
  ...tenant,
  title: text('title').notNull(),
  body: text('body').notNull(),
  groupId: uuid('group_id'),
  sendEmail: boolean('send_email').notNull().default(false),
  createdBy: uuid('created_by').notNull(),
})

export const changeLog = pgTable('change_log', {
  ...base,
  ...tenant,
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  userId: uuid('user_id').notNull(),
  action: text('action').notNull(),
  changes: jsonb('changes').$type<{ field: string; before: string | null; after: string | null }[]>().notNull().default([]),
})

/** Revisão espaçada (spec 0016): marcas "revisado" por pessoa, disciplina, data da aula e etapa. */
export const reviewMarks = pgTable('review_marks', {
  ...base,
  ...tenant,
  userId: uuid('user_id').notNull(),
  disciplineId: uuid('discipline_id').notNull(),
  classDate: date('class_date').notNull(),
  step: text('step').notNull(),
})

export const userPasswords = pgTable('user_passwords', {
  ...base,
  userId: uuid('user_id').notNull(),
  passwordHash: text('password_hash').notNull(),
  changedAt: tz('changed_at').notNull().defaultNow(),
})

export const loginFailures = pgTable('login_failures', {
  ...base,
  email: text('email').notNull(),
})

// ---- Mural dos grupos (spec 0018) ----
export const studyGroups = pgTable('study_groups', {
  ...base,
  ...tenant,
  name: text('name').notNull(),
  disciplineId: uuid('discipline_id'),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on'),
  closedAt: tz('closed_at'),
  idleWarnedAt: tz('idle_warned_at'),
  createdBy: uuid('created_by').notNull(),
})

export const studyGroupMembers = pgTable('study_group_members', {
  ...base,
  ...tenant,
  studyGroupId: uuid('study_group_id').notNull(),
  studentId: uuid('student_id').notNull(),
  addedBy: uuid('added_by').notNull(),
})

export const wallPosts = pgTable('wall_posts', {
  ...base,
  ...tenant,
  spaceType: text('space_type').notNull(),
  spaceId: uuid('space_id').notNull(),
  parentId: uuid('parent_id'),
  userId: uuid('user_id').notNull(),
  body: text('body').notNull(),
  pinnedAt: tz('pinned_at'),
  editedAt: tz('edited_at'),
  hiddenAt: tz('hidden_at'),
  deletedBy: uuid('deleted_by'),
})

/** Anexos do mural (spec 0031): post_id NULL = enviado mas ainda não publicado. */
export const wallAttachments = pgTable('wall_attachments', {
  ...base,
  ...tenant,
  spaceType: text('space_type').notNull(),
  spaceId: uuid('space_id').notNull(),
  postId: uuid('post_id'),
  userId: uuid('user_id').notNull(),
  storagePath: text('storage_path').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
})

export const wallReports = pgTable('wall_reports', {
  ...base,
  ...tenant,
  postId: uuid('post_id').notNull(),
  reporterId: uuid('reporter_id').notNull(),
  reason: text('reason').notNull(),
  note: text('note'),
  resolvedAt: tz('resolved_at'),
  resolvedBy: uuid('resolved_by'),
  resolution: text('resolution'),
})

export const wallMemberStates = pgTable('wall_member_states', {
  ...base,
  ...tenant,
  userId: uuid('user_id').notNull(),
  spaceType: text('space_type').notNull(),
  spaceId: uuid('space_id').notNull(),
  muted: boolean('muted').notNull().default(false),
  lastReadAt: tz('last_read_at'),
})

export const termsAcceptances = pgTable('terms_acceptances', {
  ...base,
  userId: uuid('user_id').notNull(),
  version: text('version').notNull(),
})
