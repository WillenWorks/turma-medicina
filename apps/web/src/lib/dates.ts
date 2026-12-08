import { addDays, APP_TIMEZONE, isoWeekday, localDateInZone, localToUtc } from '@turma/shared'

const tz = APP_TIMEZONE

export const todayLocal = () => localDateInZone(new Date(), tz)

export function startOfWeek(localDate: string): string {
  return addDays(localDate, 1 - isoWeekday(localDate))
}

/** [início, fim) de um dia local, em ISO UTC. */
export function dayRange(localDate: string) {
  return { from: localToUtc(localDate, '00:00', tz).toISOString(), to: localToUtc(addDays(localDate, 1), '00:00', tz).toISOString() }
}

export function rangeDays(fromLocal: string, days: number) {
  return { from: localToUtc(fromLocal, '00:00', tz).toISOString(), to: localToUtc(addDays(fromLocal, days), '00:00', tz).toISOString() }
}

export const localDateOf = (iso: string) => localDateInZone(new Date(iso), tz)

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export function formatDayLong(localDate: string) {
  const d = localToUtc(localDate, '12:00', tz)
  return new Intl.DateTimeFormat('pt-BR', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'long' }).format(d)
}

export function formatDayShort(localDate: string) {
  const d = localToUtc(localDate, '12:00', tz)
  const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone: tz, weekday: 'short' }).format(d).replace('.', '')
  const day = new Intl.DateTimeFormat('pt-BR', { timeZone: tz, day: '2-digit', month: '2-digit' }).format(d)
  return { weekday, day }
}

export function daysUntil(iso: string, fromLocal = todayLocal()) {
  const target = localDateOf(iso)
  const ms = localToUtc(target, '12:00', tz).getTime() - localToUtc(fromLocal, '12:00', tz).getTime()
  return Math.round(ms / 86_400_000)
}

export function relativeDay(iso: string) {
  const n = daysUntil(iso)
  if (n === 0) return 'hoje'
  if (n === 1) return 'amanhã'
  if (n < 0) return `há ${-n} dia${n === -1 ? '' : 's'}`
  return `em ${n} dias`
}

export { addDays }

export function formatMonth(localDate: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: tz, month: 'long', year: 'numeric' }).format(localToUtc(localDate, '12:00', tz))
}
