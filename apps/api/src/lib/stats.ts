/**
 * Modelos estatísticos do painel da plataforma (spec 0030). Funções puras, sem dependências.
 * Amostras pequenas (poucas semanas, turmas de 50–100 alunos): intervalos usam t de Student e Wilson.
 */

/** t de Student bicaudal 95% por graus de liberdade (1–30); acima disso, ~1,96. */
const T95 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042]

export function tCritical95(df: number): number {
  if (df < 1) return Number.NaN
  return df <= 30 ? T95[df - 1]! : 1.96
}

export interface Regression {
  n: number
  slope: number
  intercept: number
  r2: number
  /** Intervalo de 95% da inclinação (null com menos de 3 pontos). */
  slopeCi: [number, number] | null
}

/** Mínimos quadrados ordinários: y = intercept + slope·x. */
export function linearRegression(ys: number[], xs: number[] = ys.map((_, i) => i)): Regression {
  const n = ys.length
  if (n === 0) return { n, slope: 0, intercept: 0, r2: 0, slopeCi: null }
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx
    const dy = ys[i]! - my
    sxx += dx * dx
    sxy += dx * dy
    syy += dy * dy
  }
  const slope = sxx === 0 ? 0 : sxy / sxx
  const intercept = my - slope * mx
  const sse = ys.reduce((acc, y, i) => acc + (y - (intercept + slope * xs[i]!)) ** 2, 0)
  const r2 = syy === 0 ? 0 : Math.max(0, 1 - sse / syy)
  let slopeCi: [number, number] | null = null
  if (n >= 3 && sxx > 0) {
    const se = Math.sqrt(sse / (n - 2) / sxx)
    const t = tCritical95(n - 2)
    slopeCi = [slope - t * se, slope + t * se]
  }
  return { n, slope, intercept, r2, slopeCi }
}

export interface Forecast {
  values: number[]
  lower: number[]
  upper: number[]
  /** Desvio-padrão dos erros de um passo dentro da série (base do intervalo). */
  residualSd: number
}

/**
 * Suavização exponencial de Holt (nível + tendência), previsão de `horizon` passos com intervalo aproximado de 95%
 * (±1,96·σ·√h, σ = desvio dos erros de um passo). Valores limitados a [min, max].
 */
export function holtForecast(series: number[], horizon: number, opts: { alpha?: number; beta?: number; min?: number; max?: number } = {}): Forecast {
  const { alpha = 0.5, beta = 0.3, min = -Infinity, max = Infinity } = opts
  const clamp = (v: number) => Math.min(max, Math.max(min, v))
  if (series.length === 0) return { values: [], lower: [], upper: [], residualSd: 0 }
  let level = series[0]!
  // Tendência inicial = inclinação média das primeiras (até 3) semanas: um salto isolado no começo não domina.
  const k = Math.min(3, series.length - 1)
  let trend = k > 0 ? (series[k]! - series[0]!) / k : 0
  const errors: number[] = []
  // Com série longa, os 2 primeiros passos são aquecimento do modelo e ficam fora do desvio dos erros.
  const warmup = series.length >= 6 ? 2 : 0
  for (let i = 1; i < series.length; i++) {
    const predicted = level + trend
    if (i > warmup) errors.push(series[i]! - predicted)
    const prevLevel = level
    level = alpha * series[i]! + (1 - alpha) * (level + trend)
    trend = beta * (level - prevLevel) + (1 - beta) * trend
  }
  const residualSd = errors.length > 1 ? Math.sqrt(errors.reduce((a, e) => a + e * e, 0) / (errors.length - 1)) : 0
  const values: number[] = []
  const lower: number[] = []
  const upper: number[] = []
  for (let h = 1; h <= horizon; h++) {
    const v = level + h * trend
    const margin = 1.96 * residualSd * Math.sqrt(h)
    values.push(clamp(v))
    lower.push(clamp(v - margin))
    upper.push(clamp(v + margin))
  }
  return { values, lower, upper, residualSd }
}

/** Intervalo de Wilson (95%) para uma proporção k/n; melhor que o normal com n pequeno. */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) return [0, 0]
  const p = k / n
  const den = 1 + (z * z) / n
  const center = (p + (z * z) / (2 * n)) / den
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den
  return [Math.max(0, center - half), Math.min(1, center + half)]
}

/** Quantas semanas seguidas, contando da mais recente para trás, ficaram na meta ou acima. */
export function trailingWeeksAtOrAbove(rates: number[], target: number): number {
  let n = 0
  for (let i = rates.length - 1; i >= 0 && rates[i]! >= target; i--) n++
  return n
}

export type Health = 'saudavel' | 'atencao' | 'risco' | 'sem_dados'

/**
 * Situação da turma: meta do piloto = 70% dos alunos ativos na semana (plano de produto).
 * Saudável: na meta e sem queda significativa. Risco: abaixo de 40% ou em queda significativa (IC da inclinação todo < 0).
 */
export function healthOf(input: { students: number; lastRate: number; trend: Regression }, target = 0.7): Health {
  if (input.students === 0) return 'sem_dados'
  const falling = input.trend.slopeCi !== null && input.trend.slopeCi[1] < 0
  if (input.lastRate < 0.4 || falling) return 'risco'
  if (input.lastRate >= target) return 'saudavel'
  return 'atencao'
}

/** Segunda-feira (YYYY-MM-DD) da semana de uma data local. */
export function weekStart(localDate: string): string {
  const d = new Date(`${localDate}T00:00:00Z`)
  const dow = (d.getUTCDay() + 6) % 7
  d.setUTCDate(d.getUTCDate() - dow)
  return d.toISOString().slice(0, 10)
}

export function addDays(localDate: string, days: number): string {
  const d = new Date(`${localDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** As `n` segundas-feiras até a semana de `today`, da mais antiga para a atual. */
export function lastWeeks(today: string, n: number): string[] {
  const current = weekStart(today)
  return Array.from({ length: n }, (_, i) => addDays(current, -7 * (n - 1 - i)))
}
