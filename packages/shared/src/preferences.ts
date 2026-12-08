/** Preferências de cada pessoa (spec 0008). No banco fica só o que ela mudou; o resto vem daqui. */
import type { NotificationKind } from './types'

export const THEMES = ['claro', 'escuro', 'auto'] as const
export type Theme = (typeof THEMES)[number]
export const THEME_LABELS: Record<Theme, string> = { claro: 'Claro', escuro: 'Escuro', auto: 'Automático' }

export const TEXT_SIZES = ['normal', 'grande', 'extra'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const TEXT_SIZE_LABELS: Record<TextSize, string> = { normal: 'Normal', grande: 'Grande', extra: 'Extra grande' }
/** Tamanho da fonte base (o Tailwind usa rem, então tudo escala junto). */
export const TEXT_SIZE_PERCENT: Record<TextSize, number> = { normal: 100, grande: 112.5, extra: 125 }

export const AGENDA_VIEWS = ['lista', 'dia', 'semana', 'mes'] as const
export type AgendaView = (typeof AGENDA_VIEWS)[number]
export const AGENDA_VIEW_LABELS: Record<AgendaView, string> = { lista: 'Lista', dia: 'Dia', semana: 'Semana', mes: 'Mês' }

// ---- Notificações (spec 0013) ------------------------------------------------------

export const NOTIFICATION_CATEGORIES = ['provas', 'tarefas', 'aulas', 'avisos', 'grupos', 'mural', 'lembretes'] as const
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number]
export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  provas: 'Provas e eventos',
  tarefas: 'Tarefas',
  aulas: 'Mudanças de aula',
  avisos: 'Avisos gerais',
  grupos: 'Grupos',
  mural: 'Mural dos grupos',
  lembretes: 'Lembretes',
}

export const KIND_CATEGORY: Record<NotificationKind, NotificationCategory> = {
  event_created: 'provas',
  event_updated: 'provas',
  task_created: 'tarefas',
  task_updated: 'tarefas',
  session_changed: 'aulas',
  announcement: 'avisos',
  group_added: 'grupos',
  reminder_event: 'lembretes',
  reminder_task: 'lembretes',
  wall_post: 'mural',
  wall_reply: 'mural',
  wall_moderation: 'mural',
  wall_group: 'mural',
}

export const EMAIL_MODES = ['imediato', 'resumo', 'desligado'] as const
export type EmailMode = (typeof EMAIL_MODES)[number]
export const EMAIL_MODE_LABELS: Record<EmailMode, string> = { imediato: 'Na hora', resumo: 'No resumo', desligado: 'Não' }

export const EXAM_REMINDERS = ['3d', '1d', 'manha'] as const
export const TASK_REMINDERS = ['1d', 'manha'] as const
export type ExamReminder = (typeof EXAM_REMINDERS)[number]
export type TaskReminder = (typeof TASK_REMINDERS)[number]
export const REMINDER_LABELS: Record<ExamReminder, string> = { '3d': '3 dias antes', '1d': '1 dia antes', manha: 'Na manhã do dia (07:00)' }

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

export interface NotificationPreferences {
  email: Record<NotificationCategory, EmailMode>
  push: Record<NotificationCategory, boolean>
  quiet: { enabled: boolean; start: string; end: string }
  reminders: { exam: ExamReminder[]; task: TaskReminder[] }
  digest: { tomorrow: boolean; email: boolean; push: boolean }
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  email: { provas: 'imediato', tarefas: 'desligado', aulas: 'imediato', avisos: 'imediato', grupos: 'desligado', mural: 'desligado', lembretes: 'imediato' },
  push: { provas: true, tarefas: true, aulas: true, avisos: true, grupos: true, mural: true, lembretes: true },
  quiet: { enabled: true, start: '22:00', end: '07:00' },
  reminders: { exam: ['3d', '1d'], task: ['1d'] },
  digest: { tomorrow: false, email: true, push: true },
}

// ---- Estudo: revisão espaçada (spec 0016) ----
export const REVIEW_STEPS = ['1d', '7d', '30d'] as const
export type ReviewStep = (typeof REVIEW_STEPS)[number]
export const REVIEW_STEP_DAYS: Record<ReviewStep, number> = { '1d': 1, '7d': 7, '30d': 30 }
export const REVIEW_STEP_LABELS: Record<ReviewStep, string> = { '1d': '1 dia', '7d': '1 semana', '30d': '1 mês' }

export interface StudyPreferences {
  reviews: boolean
  steps: ReviewStep[]
}

export const DEFAULT_STUDY_PREFERENCES: StudyPreferences = { reviews: true, steps: ['1d', '7d', '30d'] }

export interface Preferences {
  theme: Theme
  textSize: TextSize
  agendaView: AgendaView
  notifications: NotificationPreferences
  study: StudyPreferences
}

export const DEFAULT_PREFERENCES: Preferences = { theme: 'auto', textSize: 'normal', agendaView: 'semana', notifications: DEFAULT_NOTIFICATION_PREFERENCES, study: DEFAULT_STUDY_PREFERENCES }

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)
const time = (v: unknown, fallback: string) => (typeof v === 'string' && TIME_PATTERN.test(v) ? v : fallback)
const subset = <T extends string>(allowed: readonly T[], v: unknown, fallback: T[]): T[] =>
  Array.isArray(v) ? allowed.filter((a) => v.includes(a)) : fallback

/** Campo a campo: um valor ruim no banco não derruba as outras escolhas. */
export function resolveNotificationPreferences(stored: unknown): NotificationPreferences {
  const s = obj(stored)
  const d = DEFAULT_NOTIFICATION_PREFERENCES
  const email = obj(s.email)
  const push = obj(s.push)
  const quiet = obj(s.quiet)
  const reminders = obj(s.reminders)
  const digest = obj(s.digest)
  const perCategory = <V>(fn: (c: NotificationCategory) => V) =>
    Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, fn(c)])) as Record<NotificationCategory, V>
  return {
    email: perCategory((c) => pick(EMAIL_MODES, email[c], d.email[c])),
    push: perCategory((c) => bool(push[c], d.push[c])),
    quiet: { enabled: bool(quiet.enabled, d.quiet.enabled), start: time(quiet.start, d.quiet.start), end: time(quiet.end, d.quiet.end) },
    reminders: { exam: subset(EXAM_REMINDERS, reminders.exam, d.reminders.exam), task: subset(TASK_REMINDERS, reminders.task, d.reminders.task) },
    digest: { tomorrow: bool(digest.tomorrow, d.digest.tomorrow), email: bool(digest.email, d.digest.email), push: bool(digest.push, d.digest.push) },
  }
}

export function resolveStudyPreferences(stored: unknown): StudyPreferences {
  const s = obj(stored)
  const d = DEFAULT_STUDY_PREFERENCES
  return { reviews: bool(s.reviews, d.reviews), steps: subset(REVIEW_STEPS, s.steps, d.steps) }
}

const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

/** Lê o JSON guardado com defesa: valor inválido ou ausente vira o padrão. */
export function resolvePreferences(stored: unknown): Preferences {
  const s = stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {}
  return {
    theme: pick(THEMES, s.theme, DEFAULT_PREFERENCES.theme),
    textSize: pick(TEXT_SIZES, s.textSize, DEFAULT_PREFERENCES.textSize),
    agendaView: pick(AGENDA_VIEWS, s.agendaView, DEFAULT_PREFERENCES.agendaView),
    notifications: resolveNotificationPreferences(s.notifications),
    study: resolveStudyPreferences(s.study),
  }
}

/** Junta a mudança ao que está guardado, sem apagar chaves que já existiam. */
export function mergePreferences(stored: Record<string, unknown>, patch: Partial<Preferences>): Record<string, unknown> {
  const out = { ...stored }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) out[key] = value
  }
  return out
}
