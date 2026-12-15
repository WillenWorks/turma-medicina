/** Passagem de período (spec 0028). Regras puras. */

export interface CurrentTerm {
  label: string
  periodNumber: number
  startsOn: string
}

export interface AdvanceInput {
  label: string
  startsOn: string
}

export type AdvanceProblem = 'rotulo' | 'data' | 'data_anterior' | 'ultimo'

/** Cursos de saúde mais longos (Medicina) têm 12 períodos; margem para repetição/internato estendido. */
export const MAX_PERIOD = 16

export function nextTermDefaults(current: CurrentTerm): { label: string; periodNumber: number } {
  const periodNumber = current.periodNumber + 1
  return { label: `${periodNumber}º período`, periodNumber }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function validDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export function validateAdvance(current: CurrentTerm, input: AdvanceInput): AdvanceProblem[] {
  const problems: AdvanceProblem[] = []
  const label = input.label.trim()
  if (label.length < 2 || label.length > 60) problems.push('rotulo')
  if (!validDate(input.startsOn)) problems.push('data')
  else if (input.startsOn <= current.startsOn) problems.push('data_anterior')
  if (current.periodNumber + 1 > MAX_PERIOD) problems.push('ultimo')
  return problems
}

/** Dia anterior (YYYY-MM-DD): fim do período que acaba. */
export function dayBefore(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().slice(0, 10)
}

/** Código do grupo raiz do período: P1, P2… (os outros códigos se mantêm). */
export function rootCode(periodNumber: number): string {
  return `P${periodNumber}`
}
