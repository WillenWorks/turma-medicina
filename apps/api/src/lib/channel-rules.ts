import { addDays, localDateInZone, localToUtc, type EmailMode, type NotificationPreferences } from '@turma/shared'
import type { ReminderRef, ReminderWindow } from './notification-rules'

/** Canais de cada aviso (spec 0013): e-mail, push, silêncio noturno, lembretes à escolha e resumo diário. */

export type EmailStatus = 'pending' | 'digest' | 'skipped'
export type PushStatus = 'pending' | 'held' | 'skipped'

/** E-mail só sai se quem publicou marcou "Enviar por e-mail" E o aluno não desligou aquele tipo. */
export function emailStatusFor(publisherWantsEmail: boolean, mode: EmailMode): EmailStatus {
  if (!publisherWantsEmail || mode === 'desligado') return 'skipped'
  return mode === 'resumo' ? 'digest' : 'pending'
}

const localTime = (now: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(now)

/** Dentro do silêncio noturno: devolve o instante em que ele termina. Fora (ou desligado): null. */
export function quietUntil(now: Date, quiet: NotificationPreferences['quiet'], timeZone: string): Date | null {
  if (!quiet.enabled || quiet.start === quiet.end) return null
  const t = localTime(now, timeZone)
  const today = localDateInZone(now, timeZone)
  const crossesMidnight = quiet.start > quiet.end
  if (crossesMidnight) {
    if (t >= quiet.start) return localToUtc(addDays(today, 1), quiet.end, timeZone)
    if (t < quiet.end) return localToUtc(today, quiet.end, timeZone)
    return null
  }
  return t >= quiet.start && t < quiet.end ? localToUtc(today, quiet.end, timeZone) : null
}

/** Push segue só a escolha do aluno; no silêncio fica guardado até o fim dele. */
export function pushStatusFor(input: {
  wanted: boolean
  configured: boolean
  now: Date
  quiet: NotificationPreferences['quiet']
  timeZone: string
}): { status: PushStatus; after: Date | null } {
  if (!input.wanted || !input.configured) return { status: 'skipped', after: null }
  const until = quietUntil(input.now, input.quiet, input.timeZone)
  return until ? { status: 'held', after: until } : { status: 'pending', after: null }
}

const HOUR_MS = 3_600_000
const MORNING = '07:00'


/**
 * Janelas de lembrete "abertas" agora para um item. A chave única por pessoa impede repetir,
 * então rodar a cada 15 min é seguro.
 */
export function reminderWindowsDue(now: Date, item: { ref: ReminderRef; at: Date; allDay: boolean }, timeZone: string): ReminderWindow[] {
  const day = localDateInZone(item.at, timeZone)
  const end = item.allDay ? localToUtc(addDays(day, 1), '00:00', timeZone) : item.at
  if (now >= end) return []
  const out: ReminderWindow[] = []
  const left = item.at.getTime() - now.getTime()
  if (item.ref === 'event' && left > 24 * HOUR_MS && left <= 72 * HOUR_MS) out.push('3d')
  if (left > 0 && left <= 24 * HOUR_MS) out.push('1d')
  if (now >= localToUtc(day, MORNING, timeZone)) out.push('manha')
  return out
}

export function wantsReminder(reminders: NotificationPreferences['reminders'], ref: ReminderRef, window: ReminderWindow): boolean {
  return ref === 'event' ? reminders.exam.includes(window) : (reminders.task as string[]).includes(window)
}

export const DIGEST_TIME = '20:00'

export function isDigestTime(now: Date, timeZone: string): boolean {
  return localTime(now, timeZone) >= DIGEST_TIME
}

const weekdayDay = (date: string, timeZone: string) => {
  const noon = localToUtc(date, '12:00', timeZone)
  const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone, weekday: 'short' }).format(noon).replace('.', '')
  const dm = new Intl.DateTimeFormat('pt-BR', { timeZone, day: '2-digit', month: '2-digit' }).format(noon)
  return `${weekday} ${dm}`
}

/** "Amanhã (qua 09/12): 3 aulas · Prova de Anatomia 08:00 · Relatório vence 23:59" + avisos guardados para o resumo. */
export function digestSummary(input: {
  tomorrow: string
  classes: number
  events: { type: string; title: string; startsAt: Date; allDay: boolean }[]
  tasks: { title: string; dueAt: Date }[]
  held: string[]
  timeZone: string
}): { headline: string; lines: string[] } | null {
  const parts: string[] = []
  if (input.classes > 0) parts.push(`${input.classes} ${input.classes === 1 ? 'aula' : 'aulas'}`)
  for (const e of input.events) parts.push(e.allDay ? e.title : `${e.title} ${localTime(e.startsAt, input.timeZone)}`)
  for (const t of input.tasks) parts.push(`${t.title} vence ${localTime(t.dueAt, input.timeZone)}`)
  if (parts.length === 0 && input.held.length === 0) return null
  const head = `Amanhã (${weekdayDay(input.tomorrow, input.timeZone)})`
  return { headline: parts.length ? `${head}: ${parts.join(' · ')}` : `${head}: nada na agenda`, lines: input.held }
}

/** "Android · Chrome" a partir do user-agent, para a pessoa reconhecer o aparelho na lista. */
export function deviceName(userAgent: string | undefined): string {
  if (!userAgent) return 'Aparelho'
  const os = /iPhone/.test(userAgent)
    ? 'iPhone'
    : /iPad/.test(userAgent)
      ? 'iPad'
      : /Android/.test(userAgent)
        ? 'Android'
        : /Windows/.test(userAgent)
          ? 'Windows'
          : /Mac OS X|Macintosh/.test(userAgent)
            ? 'Mac'
            : /Linux/.test(userAgent)
              ? 'Linux'
              : null
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /SamsungBrowser/.test(userAgent)
      ? 'Samsung Internet'
      : /Firefox|FxiOS/.test(userAgent)
        ? 'Firefox'
        : /Chrome|CriOS/.test(userAgent)
          ? 'Chrome'
          : /Safari/.test(userAgent)
            ? 'Safari'
            : null
  return [os, browser].filter(Boolean).join(' · ') || 'Aparelho'
}

/** Remetente VAPID: os serviços de push só aceitam https: ou mailto:. Em desenvolvimento (http://localhost) usa um mailto genérico. */
export function vapidSubject(explicit: string, webOrigin: string): string {
  if (explicit) return explicit
  return webOrigin.startsWith('https://') ? webOrigin : 'mailto:push@localhost'
}
