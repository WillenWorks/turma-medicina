import { z } from 'zod'
import { EVENT_TYPES, SESSION_STATUSES, SLOT_KINDS, VISIBILITIES } from './academic'
import { MATERIAL_CATEGORIES, MAX_UPLOAD_BYTES } from './materials'
import { AGENDA_VIEWS, EMAIL_MODES, EXAM_REMINDERS, NOTIFICATION_CATEGORIES, REVIEW_STEPS, TASK_REMINDERS, TEXT_SIZES, THEMES, TIME_PATTERN } from './preferences'
import { PASSWORD_MAX_LENGTH } from './password'
import { ROLES } from './roles'
import { SEASONAL_BODY_MAX, SEASONAL_THEMES, SEASONAL_TITLE_MAX } from './seasonal'
import { normalizeWearItems, WEAR_ITEMS } from './wear-items'
import { MAX_PROFESSOR_EMAILS, normalizeWhatsapp, PROFESSOR_TITLES } from './professors'

export const googleLoginRequest = z.object({
  credential: z.string().min(1, 'Credencial do Google ausente'),
})

export const claimRequest = z.object({
  codigo: z
    .string()
    .trim()
    .regex(/^\d{3,10}$/, 'Informe só os números da matrícula'),
})

export const devLoginRequest = z.object({
  email: z.string().email(),
  name: z.string().min(1),
})

export const agendaQuery = z.object({
  from: z.iso.datetime({ offset: true, message: 'Data/hora inválida' }),
  to: z.iso.datetime({ offset: true, message: 'Data/hora inválida' }),
})

/** Opções de aviso ao publicar/editar algo da turma. Omitidas → padrão do servidor (ver spec 0007). */
const notifyOptions = {
  notify: z.boolean().optional(),
  sendEmail: z.boolean().optional(),
}

const wearItems = z.array(z.enum(WEAR_ITEMS)).transform(normalizeWearItems)

const eventFields = z.object({
  type: z.enum(EVENT_TYPES),
  title: z.string().trim().min(1, 'Informe o título').max(200, 'Título muito longo'),
  description: z.string().max(5000).nullish(),
  startsAt: z.iso.datetime({ offset: true, message: 'Data/hora inválida' }),
  endsAt: z.iso.datetime({ offset: true, message: 'Data/hora inválida' }).nullish(),
  allDay: z.boolean().default(false),
  disciplineId: z.uuid().nullish(),
  groupId: z.uuid().nullish(),
  roomId: z.uuid().nullish(),
  /** Omitido = não mexe. */
  wearItems: wearItems.nullish(),
  ...notifyOptions,
})

const endAfterStart = (e: { startsAt: string; endsAt?: string | null }) => !e.endsAt || e.endsAt >= e.startsAt
const endAfterStartError = { message: 'O fim deve ser depois do início', path: ['endsAt'] }

export const createEventRequest = eventFields
  .extend({ visibility: z.enum(VISIBILITIES).default('turma') })
  .refine(endAfterStart, endAfterStartError)

/** "Para a turma / só para mim" não muda numa edição. */
export const updateEventRequest = eventFields.refine(endAfterStart, endAfterStartError)

export type GoogleLoginRequest = z.infer<typeof googleLoginRequest>
export type ClaimRequest = z.infer<typeof claimRequest>
export type DevLoginRequest = z.infer<typeof devLoginRequest>
export type AgendaQuery = z.infer<typeof agendaQuery>
export type CreateEventRequest = z.infer<typeof createEventRequest>
export type UpdateEventRequest = z.infer<typeof updateEventRequest>

const localDate = z.iso.date({ message: 'Data inválida' })
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:00)?$/, 'Horário inválido (use HH:MM)')

export const sessionKey = z.object({
  slotId: z.uuid('slot_id is required'),
  date: localDate,
})

export const updateSessionRequest = sessionKey
  .extend({
    status: z.enum(SESSION_STATUSES).optional(),
    startTime: localTime.nullish(),
    endTime: localTime.nullish(),
    audienceGroupId: z.uuid().nullish(),
    roomName: z.string().trim().max(120).nullish(),
    notes: z.string().max(2000).nullish(),
    maxGroupSize: z.number().int().min(2).max(60).nullish(),
  })
  .refine((s) => !s.startTime || !s.endTime || s.endTime > s.startTime, {
    message: 'O fim deve ser depois do início',
    path: ['endTime'],
  })

export const createWorkGroupRequest = sessionKey.extend({
  name: z.string().trim().max(60).nullish(),
  studentIds: z.array(z.uuid()).min(1, 'Escolha pelo menos um aluno').max(60),
})

export const addWorkGroupMembersRequest = z.object({
  groupId: z.uuid('group_id is required'),
  studentIds: z.array(z.uuid()).min(1, 'Escolha pelo menos um aluno').max(60),
})

export const removeWorkGroupMemberRequest = z.object({
  groupId: z.uuid('group_id is required'),
  studentId: z.uuid('student_id is required'),
})

export const copyWorkGroupRequest = sessionKey.extend({
  fromGroupId: z.uuid('from_group_id is required'),
})

const slotFields = {
  disciplineId: z.uuid().nullish(),
  groupId: z.uuid().nullish(),
  professorId: z.uuid().nullish(),
  roomName: z.string().trim().max(120).nullish(),
  kind: z.enum(SLOT_KINDS),
  weekday: z.number().int().min(1).max(7),
  startTime: localTime,
  endTime: localTime,
  notes: z.string().max(2000).nullish(),
}

export const createSlotRequest = z
  .object({ ...slotFields, validFrom: localDate, wearItems: wearItems.nullish() })
  .refine((s) => s.endTime > s.startTime, { message: 'O fim deve ser depois do início', path: ['endTime'] })

export const updateSlotRequest = z
  .object({ ...slotFields, effectiveFrom: localDate })
  .refine((s) => s.endTime > s.startTime, { message: 'O fim deve ser depois do início', path: ['endTime'] })

export const removeSlotRequest = z.object({ effectiveFrom: localDate })

export const slotWearItemsRequest = z.object({ wearItems })

/** `session` = só este dia; `slot` = todas as semanas desta linha da grade, inclusive as passadas. */
export const sessionWearItemsRequest = sessionKey.extend({ wearItems, scope: z.enum(['session', 'slot']) })

export type SessionWearItemsRequest = z.infer<typeof sessionWearItemsRequest>
export type SessionKey = z.infer<typeof sessionKey>
export type UpdateSessionRequest = z.infer<typeof updateSessionRequest>
export type CreateWorkGroupRequest = z.infer<typeof createWorkGroupRequest>
export type CreateSlotRequest = z.infer<typeof createSlotRequest>
export type UpdateSlotRequest = z.infer<typeof updateSlotRequest>

const optionalOccurrence = {
  slotId: z.uuid().nullish(),
  sessionDate: z.iso.date({ message: 'Data inválida' }).nullish(),
}

export const createTaskRequest = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(200, 'Título muito longo'),
  description: z.string().max(5000).nullish(),
  dueAt: z.iso.datetime({ offset: true, message: 'Data/hora inválida' }).nullish(),
  disciplineId: z.uuid().nullish(),
  groupId: z.uuid().nullish(),
  ...optionalOccurrence,
  ...notifyOptions,
})

export const updateTaskRequest = createTaskRequest

export const TASK_FILTERS = ['pendentes', 'concluidas', 'todas'] as const

export const SCOPE_CHOICES = ['mine', 'all'] as const

export const listTasksRequest = z.object({
  filter: z.enum(TASK_FILTERS).default('pendentes'),
  /** 'all' só tem efeito para a liderança (admin, líder, vice). */
  scope: z.enum(SCOPE_CHOICES).default('mine'),
  disciplineId: z.uuid().nullish(),
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(100).default(50),
})

export const completeTaskRequest = z.object({ done: z.boolean() })

export const upsertClassLogRequest = sessionKey.extend({
  summary: z.string().trim().min(1, 'Escreva o que foi feito na aula').max(10000),
})

const materialTitle = z.string().trim().min(1, 'Informe o título').max(200)
const materialUrl = z.url({ protocol: /^https?$/, message: 'Link inválido (use http/https)' })

/** Link (Drive ou site) **ou** arquivo já enviado ao Storage (storage_path devolvido por /materials/upload-url). */
export const createMaterialRequest = z
  .object({
    title: materialTitle,
    url: materialUrl.nullish(),
    category: z.enum(MATERIAL_CATEGORIES).optional(),
    storagePath: z.string().max(300).nullish(),
    fileName: z.string().max(255).nullish(),
    sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES).nullish(),
    mimeType: z.string().max(150).nullish(),
    disciplineId: z.uuid().nullish(),
    taskId: z.uuid().nullish(),
    ...optionalOccurrence,
  })
  .refine((m) => Boolean(m.url) !== Boolean(m.storagePath), { message: 'Informe um link ou envie um arquivo', path: ['url'] })
  .refine((m) => !m.storagePath || (m.fileName && m.sizeBytes && m.mimeType), { message: 'Dados do arquivo incompletos', path: ['storage_path'] })

export const updateMaterialRequest = z.object({
  title: materialTitle,
  category: z.enum(MATERIAL_CATEGORIES),
  /** Só para links; arquivo enviado não troca de conteúdo. */
  url: materialUrl.nullish(),
})

export const uploadUrlRequest = z.object({
  fileName: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive(),
  mimeType: z.string().max(150).default(''),
  disciplineId: z.uuid().nullish(),
})

export const reviewAccessRequest = z.object({
  approve: z.boolean(),
  studentId: z.uuid().nullish(),
  /** Confirma tirar a matrícula de outra conta que já estava vinculada. */
  reassign: z.boolean().default(false),
})

export const setRoleRequest = z.object({ role: z.enum(ROLES) })

export type CreateTaskRequest = z.infer<typeof createTaskRequest>
export type ListTasksRequest = z.infer<typeof listTasksRequest>
export type CreateMaterialRequest = z.infer<typeof createMaterialRequest>
export type UpdateMaterialRequest = z.infer<typeof updateMaterialRequest>
export type UploadUrlRequest = z.infer<typeof uploadUrlRequest>
export type ReviewAccessRequest = z.infer<typeof reviewAccessRequest>

export const commentTarget = z.object({
  targetType: z.enum(['task', 'session', 'event']),
  targetId: z.string().min(1, 'target_id is required').max(80),
})

export const createCommentRequest = commentTarget.extend({
  body: z.string().trim().min(1, 'Escreva o comentário').max(2000, 'Comentário muito longo (máx. 2.000 caracteres)'),
})

export const updateCommentRequest = z.object({
  body: z.string().trim().min(1, 'Escreva o comentário').max(2000, 'Comentário muito longo (máx. 2.000 caracteres)'),
})

export const calendarFeedQuery = z.object({
  token: z.string().min(20).max(100).optional(),
  verde: z.enum(['0', '1']).default('0'),
})

export type CommentTargetInput = z.infer<typeof commentTarget>

const institutionalEmail = z.string().trim().email('E-mail inválido').max(200)

export const emailCodeRequest = z.object({ email: institutionalEmail })

/** Spec 0017. O tamanho máximo aqui só barra abuso; as regras de verdade ficam em `passwordProblem`. */
const passwordField = z.string().min(1, 'Digite a senha').max(PASSWORD_MAX_LENGTH * 4, 'Senha longa demais')

export const passwordLoginRequest = z.object({ email: institutionalEmail, password: passwordField })
export type PasswordLoginRequest = z.infer<typeof passwordLoginRequest>

export const setPasswordRequest = z.object({ password: passwordField, currentPassword: passwordField.optional() })
export type SetPasswordRequest = z.infer<typeof setPasswordRequest>

export const emailVerifyRequest = z.object({
  email: institutionalEmail,
  code: z.string().trim().regex(/^\d{6}$/, 'O código tem 6 números'),
})

export const listNotificationsRequest = z.object({
  offset: z.number().int().min(0).default(0),
  limit: z.number().int().min(1).max(100).default(30),
})

/** ids ausente = marcar todos como lidos. */
export const markNotificationsReadRequest = z.object({ ids: z.array(z.uuid()).max(200).nullish() })

export const createAnnouncementRequest = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(150),
  body: z.string().trim().min(1, 'Escreva o aviso').max(3000),
  groupId: z.uuid().nullish(),
  sendEmail: z.boolean().default(false),
})

const perCategory = <T extends z.ZodType>(value: T) =>
  z.strictObject(Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, value])) as Record<(typeof NOTIFICATION_CATEGORIES)[number], T>)
const hhmm = z.string().regex(TIME_PATTERN, 'use HH:MM')

/** Bloco completo (a tela manda tudo de uma vez; a API substitui o bloco anterior). */
export const notificationPreferencesSchema = z.strictObject({
  email: perCategory(z.enum(EMAIL_MODES)),
  push: perCategory(z.boolean()),
  quiet: z.strictObject({ enabled: z.boolean(), start: hhmm, end: hhmm }),
  reminders: z.strictObject({ exam: z.array(z.enum(EXAM_REMINDERS)).max(3), task: z.array(z.enum(TASK_REMINDERS)).max(2) }),
  digest: z.strictObject({ tomorrow: z.boolean(), email: z.boolean(), push: z.boolean() }),
})

export const preferencesRequest = z.strictObject({
  notifications: notificationPreferencesSchema.optional(),
  theme: z.enum(THEMES).optional(),
  textSize: z.enum(TEXT_SIZES).optional(),
  agendaView: z.enum(AGENDA_VIEWS).optional(),
  study: z.strictObject({ reviews: z.boolean(), steps: z.array(z.enum(REVIEW_STEPS)).max(3) }).optional(),
})

export type PreferencesRequest = z.infer<typeof preferencesRequest>

/** Marcar/desmarcar uma revisão (spec 0016). */
export const markReviewRequest = z.object({
  disciplineId: z.uuid('discipline_id is required'),
  classDate: z.iso.date('class_date is required'),
  step: z.enum(REVIEW_STEPS),
  done: z.boolean(),
})

export type MarkReviewRequest = z.infer<typeof markReviewRequest>

/** Inscrição de push do navegador (PushSubscription.toJSON()). */
export const pushSubscribeRequest = z.object({
  endpoint: z.url('endpoint is required').max(1000).startsWith('https://'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})
export type PushSubscribeRequest = z.infer<typeof pushSubscribeRequest>

export type CreateAnnouncementRequest = z.infer<typeof createAnnouncementRequest>

// ---- Mural dos grupos (spec 0018) ----
export const WALL_BODY_MAX = 4000
export const WALL_REPORT_REASONS = ['paciente', 'ofensa', 'outro'] as const
export const WALL_REPORT_REASON_LABELS: Record<(typeof WALL_REPORT_REASONS)[number], string> = {
  paciente: 'Dado que identifica paciente',
  ofensa: 'Ofensa ou assédio',
  outro: 'Outro motivo',
}

export const wallSpaceQuery = z.object({ space: z.string().regex(/^[gs]:[0-9a-f-]{36}$/i, 'space is required') })
const wallBody = z.string().trim().min(1, 'Escreva alguma coisa').max(WALL_BODY_MAX, `No máximo ${WALL_BODY_MAX} caracteres`)

/** Anexos (spec 0031): até 5 por postagem ou resposta; com anexo, o texto pode ficar vazio. */
export const WALL_ATTACHMENTS_MAX = 5
export const createWallPostRequest = z
  .object({
    space: wallSpaceQuery.shape.space,
    body: z.string().trim().max(WALL_BODY_MAX, `No máximo ${WALL_BODY_MAX} caracteres`).default(''),
    parentId: z.uuid().optional(),
    attachmentIds: z.array(z.uuid()).max(WALL_ATTACHMENTS_MAX, `No máximo ${WALL_ATTACHMENTS_MAX} anexos`).default([]),
  })
  .refine((p) => p.body.length > 0 || p.attachmentIds.length > 0, { message: 'Escreva alguma coisa ou anexe um arquivo', path: ['body'] })
export const wallAttachmentUploadRequest = z.object({
  space: wallSpaceQuery.shape.space,
  fileName: z.string().trim().min(1).max(255),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
  mimeType: z.string().max(150).default(''),
})
export type WallAttachmentUploadRequest = z.infer<typeof wallAttachmentUploadRequest>
export type CreateWallPostRequest = z.input<typeof createWallPostRequest>
export const updateWallPostRequest = z.object({ body: wallBody })
export const pinWallPostRequest = z.object({ pinned: z.boolean() })
export const reportWallPostRequest = z.object({ reason: z.enum(WALL_REPORT_REASONS), note: z.string().trim().max(500).optional() })
export type ReportWallPostRequest = z.infer<typeof reportWallPostRequest>
export const resolveWallReportRequest = z.object({ action: z.enum(['restaurar', 'remover']) })
export const muteWallRequest = z.object({ muted: z.boolean() })
export const acceptTermsRequest = z.object({ version: z.string().min(1).max(40) })

const groupName = z.string().trim().min(2, 'Nome muito curto').max(80, 'No máximo 80 caracteres')
const studentIdList = z.array(z.uuid()).max(80)

export const createStudyGroupRequest = z.object({
  name: groupName,
  disciplineId: z.uuid().nullable().optional(),
  endsOn: z.iso.date().nullable(),
  studentIds: studentIdList,
})
export type CreateStudyGroupRequest = z.infer<typeof createStudyGroupRequest>
export const updateStudyGroupRequest = z.object({ name: groupName, endsOn: z.iso.date().nullable() })
export const addStudyGroupMembersRequest = z.object({ studentIds: studentIdList.min(1, 'Escolha alguém') })

export const saveDivisionRequest = z.object({
  /** Aparece como "Turma {código}" na agenda: curto. */
  code: z.string().trim().min(1, 'Dê um código curto').max(14, 'Código: no máximo 14 caracteres'),
  name: groupName,
  disciplineId: z.uuid().nullable().optional(), studentIds: studentIdList })
export type SaveDivisionRequest = z.infer<typeof saveDivisionRequest>

// Professores (spec 0021) ----------------------------------------------------
export const saveProfessorRequest = z.object({
  name: z.string().trim().min(3, 'Informe o nome').max(160, 'Nome muito longo'),
  title: z.enum(PROFESSOR_TITLES).default('professor'),
  emails: z
    .array(z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')))
    .max(MAX_PROFESSOR_EMAILS, `No máximo ${MAX_PROFESSOR_EMAILS} e-mails`)
    .default([])
    .transform((list) => [...new Set(list)]),
  whatsapp: z
    .string()
    .trim()
    .max(30)
    .nullish()
    .transform((v, ctx) => {
      if (!v) return null
      const n = normalizeWhatsapp(v)
      if (!n) {
        ctx.addIssue({ code: 'custom', message: 'WhatsApp inválido: use DDD + número, ex.: (49) 99999-1234' })
        return z.NEVER
      }
      return n
    }),
})

export const setProfessorDisciplinesRequest = z.object({
  links: z.array(z.object({ disciplineId: z.uuid('discipline_id is required'), groupId: z.uuid().nullish() })).max(40),
})

export type SaveProfessorRequest = z.infer<typeof saveProfessorRequest>
export type SetProfessorDisciplinesRequest = z.infer<typeof setProfessorDisciplinesRequest>

// ---- Datas especiais (spec 0032) ----
export const siteSettingsRequest = z.object({
  seasonalTheme: z.enum(SEASONAL_THEMES),
})

export const saveSeasonalMessageRequest = z.object({
  title: z.string().trim().min(1, 'Informe o título').max(SEASONAL_TITLE_MAX),
  body: z.string().trim().min(1, 'Escreva a mensagem').max(SEASONAL_BODY_MAX),
  publishAt: z.iso.datetime({ offset: true, message: 'Data e hora inválidas' }),
  showModal: z.boolean().default(true),
  sendEmail: z.boolean().default(false),
})

export type SiteSettingsRequest = z.infer<typeof siteSettingsRequest>
export type SaveSeasonalMessageRequest = z.infer<typeof saveSeasonalMessageRequest>
