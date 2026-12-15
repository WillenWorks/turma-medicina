import { addDays, healthOf, holtForecast, lastWeeks, linearRegression, trailingWeeksAtOrAbove, wilson, weekStart, type Forecast, type Health, type Regression } from './stats'

/** Painel da plataforma (spec 0030): do dado bruto de uma turma (ou da soma) às métricas. Puro. */

export const ENGAGEMENT_TYPES = ['login', 'tarefa', 'revisao', 'agenda', 'comentario', 'mural'] as const
export type EngagementType = (typeof ENGAGEMENT_TYPES)[number]

export const PILOT_TARGET = 0.7
export const PILOT_WEEKS = 8
export const WINDOW_WEEKS = 12
const TREND_WEEKS = 8
const FORECAST_WEEKS = 4

export interface RawCohortData {
  /** Alunos cursando na lista da turma. */
  students: number
  /** Alunos da lista com conta vinculada. */
  linked: number
  pendingAccess: number
  /** Dias de uso de contas de alunos (desde o início da janela). */
  activity: { userId: string; day: string }[]
  /** Ações de alunos (desde o início da janela). */
  engagement: { userId: string; day: string; type: EngagementType }[]
  /** Publicações da liderança nos últimos 28 dias, por tipo. */
  published: Record<string, number>
}

export interface CohortMetrics {
  students: number
  linked: number
  pendingAccess: number
  activation: { rate: number; ci: [number, number] }
  weeks: { start: string; partial: boolean; wau: number; rate: number; engagement: Record<EngagementType, number> }[]
  dau: { day: string; users: number }[]
  mau: number
  stickiness: number
  funnel: { lista: number; contas: number; ativos28: number; ativos7: number; habituais: number }
  lastWeek: { wau: number; rate: number; ci: [number, number] }
  trend: Regression
  forecast: Forecast & { weeks: string[] }
  pilot: { target: number; weeksNeeded: number; weeksInRow: number }
  retention: { cohortWeek: string; size: number; rates: (number | null)[] }[]
  health: Health
  published: Record<string, number>
}

export function emptyRaw(): RawCohortData {
  return { students: 0, linked: 0, pendingAccess: 0, activity: [], engagement: [], published: {} }
}

export function mergeRaw(list: RawCohortData[]): RawCohortData {
  const out = emptyRaw()
  for (const r of list) {
    out.students += r.students
    out.linked += r.linked
    out.pendingAccess += r.pendingAccess
    out.activity.push(...r.activity)
    out.engagement.push(...r.engagement)
    for (const [k, v] of Object.entries(r.published)) out.published[k] = (out.published[k] ?? 0) + v
  }
  return out
}

export function windowStart(today: string): string {
  return lastWeeks(today, WINDOW_WEEKS)[0]!
}

export function computeMetrics(raw: RawCohortData, today: string): CohortMetrics {
  const weekStarts = lastWeeks(today, WINDOW_WEEKS)
  const currentWeek = weekStarts[weekStarts.length - 1]!
  // Um "dia ativo" = entrou no site ou fez alguma ação naquele dia.
  const days = new Map<string, Set<string>>()
  const mark = (userId: string, day: string) => {
    let s = days.get(day)
    if (!s) days.set(day, (s = new Set()))
    s.add(userId)
  }
  for (const a of raw.activity) mark(a.userId, a.day)
  for (const e of raw.engagement) mark(e.userId, e.day)

  const usersInWeek = new Map<string, Set<string>>(weekStarts.map((w) => [w, new Set()]))
  for (const [day, users] of days) {
    const set = usersInWeek.get(weekStart(day))
    if (set) for (const u of users) set.add(u)
  }
  const emptyEngagement = () => Object.fromEntries(ENGAGEMENT_TYPES.map((t) => [t, 0])) as Record<EngagementType, number>
  const engagementByWeek = new Map(weekStarts.map((w) => [w, emptyEngagement()]))
  for (const e of raw.engagement) {
    const row = engagementByWeek.get(weekStart(e.day))
    if (row) row[e.type]++
  }
  const rate = (n: number) => (raw.students > 0 ? n / raw.students : 0)
  const weeks = weekStarts.map((start) => {
    const wau = usersInWeek.get(start)!.size
    return { start, partial: start === currentWeek, wau, rate: rate(wau), engagement: engagementByWeek.get(start)! }
  })
  const complete = weeks.filter((w) => !w.partial)
  const completeRates = complete.map((w) => w.rate)

  const dau = Array.from({ length: 28 }, (_, i) => {
    const day = addDays(today, i - 27)
    return { day, users: days.get(day)?.size ?? 0 }
  })
  const usersSince = (from: string) => {
    const s = new Set<string>()
    for (const [day, users] of days) if (day >= from && day <= today) for (const u of users) s.add(u)
    return s
  }
  const mau = usersSince(addDays(today, -27)).size
  const active7 = usersSince(addDays(today, -6)).size
  const avgDau = dau.reduce((a, d) => a + d.users, 0) / dau.length
  const last4 = complete.slice(-4).map((w) => usersInWeek.get(w.start)!)
  const habituais = last4.length === 4 ? [...last4[0]!].filter((u) => last4.every((s) => s.has(u))).length : 0

  // Retenção: semana da primeira atividade na janela (a 1ª semana da janela fica de fora: pode ser uso anterior).
  const firstWeek = new Map<string, string>()
  for (const w of weekStarts) for (const u of usersInWeek.get(w)!) if (!firstWeek.has(u)) firstWeek.set(u, w)
  const lastComplete = complete.length ? complete[complete.length - 1]!.start : null
  const retention = weekStarts.slice(1, -1).map((cohortWeek) => {
    const members = [...firstWeek].filter(([, w]) => w === cohortWeek).map(([u]) => u)
    const rates = [1, 2, 3, 4].map((k) => {
      const target = addDays(cohortWeek, 7 * k)
      if (!lastComplete || target > lastComplete || members.length === 0) return null
      const set = usersInWeek.get(target)!
      return members.filter((u) => set.has(u)).length / members.length
    })
    return { cohortWeek, size: members.length, rates }
  })

  const trend = linearRegression(completeRates.slice(-TREND_WEEKS))
  const forecast = holtForecast(completeRates, FORECAST_WEEKS, { min: 0, max: 1 })
  const lastWeek = complete.length ? complete[complete.length - 1]! : weeks[weeks.length - 1]!
  return {
    students: raw.students,
    linked: raw.linked,
    pendingAccess: raw.pendingAccess,
    activation: { rate: rate(raw.linked), ci: wilson(raw.linked, raw.students) },
    weeks,
    dau,
    mau,
    stickiness: mau > 0 ? avgDau / mau : 0,
    funnel: { lista: raw.students, contas: raw.linked, ativos28: mau, ativos7: active7, habituais },
    lastWeek: { wau: lastWeek.wau, rate: lastWeek.rate, ci: wilson(lastWeek.wau, raw.students) },
    trend,
    forecast: { ...forecast, weeks: Array.from({ length: FORECAST_WEEKS }, (_, i) => addDays(currentWeek, 7 * i)) },
    pilot: { target: PILOT_TARGET, weeksNeeded: PILOT_WEEKS, weeksInRow: trailingWeeksAtOrAbove(completeRates, PILOT_TARGET) },
    retention,
    health: healthOf({ students: raw.students, lastRate: lastWeek.rate, trend }, PILOT_TARGET),
    published: raw.published,
  }
}
