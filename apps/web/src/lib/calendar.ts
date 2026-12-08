import type { AgendaView } from '@turma/shared'
import { addDays, localDateOf, startOfWeek } from './dates'

/** Funções puras de calendário das visões da agenda (spec 0010). Datas são "AAAA-MM-DD" no fuso da turma. */

const LIST_WINDOW_DAYS = 14
const MONTH_CELLS = 42

const firstOfMonth = (date: string) => `${date.slice(0, 7)}-01`

function shiftMonth(date: string, months: number): string {
  const [y, m] = date.split('-').map(Number) as [number, number]
  const total = y * 12 + (m - 1) + months
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-01`
}

export interface MonthCell {
  date: string
  inMonth: boolean
}

/** 6 semanas (segunda a domingo) cobrindo o mês da data. */
export function monthGrid(date: string): MonthCell[] {
  const month = date.slice(0, 7)
  const start = startOfWeek(firstOfMonth(date))
  return Array.from({ length: MONTH_CELLS }, (_, i) => {
    const d = addDays(start, i)
    return { date: d, inMonth: d.startsWith(month) }
  })
}

/** Intervalo que cada visão precisa buscar na API. */
export function viewRange(view: AgendaView, date: string): { start: string; days: number } {
  switch (view) {
    case 'dia':
      return { start: date, days: 1 }
    case 'semana':
      return { start: startOfWeek(date), days: 7 }
    case 'mes':
      return { start: startOfWeek(firstOfMonth(date)), days: MONTH_CELLS }
    case 'lista':
      return { start: date, days: LIST_WINDOW_DAYS }
  }
}

/** Setas anterior/próximo: um dia, uma semana, um mês (vai para o dia 1) ou uma janela da lista. */
export function navigate(view: AgendaView, date: string, dir: 1 | -1): string {
  switch (view) {
    case 'dia':
      return addDays(date, dir)
    case 'semana':
      return addDays(date, 7 * dir)
    case 'mes':
      return shiftMonth(date, dir)
    case 'lista':
      return addDays(date, LIST_WINDOW_DAYS * dir)
  }
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}

const DEFAULT_DURATION_MIN = 30
const MIN_HEIGHT_PCT = 2

/** Posição (top) e altura em % de um item na linha do tempo do dia. */
export function timelinePosition(start: string, end: string | null, day: { startHour: number; endHour: number }) {
  const first = day.startHour * 60
  const total = (day.endHour - day.startHour) * 60
  const s = Math.min(Math.max(toMinutes(start) - first, 0), total)
  const rawEnd = end ? toMinutes(end) : toMinutes(start) + DEFAULT_DURATION_MIN
  const e = Math.min(Math.max(rawEnd - first, s), total)
  const top = (s / total) * 100
  const height = Math.max(((e - s) / total) * 100, MIN_HEIGHT_PCT)
  return { top, height: Math.min(height, 100 - top) }
}

/** Agrupa por dia local (ordem preservada); `disciplineId` filtra. */
export function groupByDay<T extends { startsAt: string; disciplineId: string | null }>(items: T[], disciplineId?: string | null) {
  const map = new Map<string, T[]>()
  for (const item of items) {
    if (disciplineId && item.disciplineId !== disciplineId) continue
    const day = localDateOf(item.startsAt)
    const list = map.get(day)
    if (list) list.push(item)
    else map.set(day, [item])
  }
  return map
}

/**
 * Colunas para itens sobrepostos na linha do tempo (entrada ordenada por início, em minutos).
 * Cada grupo de itens que se encostam divide a largura pelo maior número de colunas usadas.
 */
export function layoutLanes(items: { start: number; end: number }[]): { lane: number; lanes: number }[] {
  const result: { lane: number; lanes: number }[] = []
  let cluster: number[] = []
  let laneEnds: number[] = []
  let clusterEnd = -1

  const close = () => {
    for (const i of cluster) {
      const r = result[i]
      if (r) r.lanes = laneEnds.length
    }
    cluster = []
    laneEnds = []
  }

  items.forEach((item, i) => {
    if (item.start >= clusterEnd) close()
    let lane = laneEnds.findIndex((end) => end <= item.start)
    if (lane === -1) lane = laneEnds.push(item.end) - 1
    else laneEnds[lane] = item.end
    result[i] = { lane, lanes: 1 }
    cluster.push(i)
    clusterEnd = Math.max(clusterEnd, item.end)
  })
  close()
  return result
}
