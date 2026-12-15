import { describe, expect, it } from 'vitest'
import { computeMetrics, emptyRaw, mergeRaw } from '../src/lib/platform-metrics'
import { addDays, lastWeeks } from '../src/lib/stats'

const today = '2026-12-16' // quarta
const weeks = lastWeeks(today, 12)

function raw(students: number, activeByWeek: number[]) {
  const r = emptyRaw()
  r.students = students
  r.linked = students
  activeByWeek.forEach((n, wi) => {
    for (let u = 0; u < n; u++) r.activity.push({ userId: `u${u}`, day: addDays(weeks[wi]!, 1) })
  })
  return r
}

describe('métricas do painel', () => {
  it('uso semanal, taxa e semana atual parcial', () => {
    const m = computeMetrics(raw(10, [5, 5, 6, 6, 7, 7, 8, 8, 8, 9, 9, 2]), today)
    expect(m.weeks).toHaveLength(12)
    expect(m.weeks[11]!.partial).toBe(true)
    expect(m.lastWeek).toMatchObject({ wau: 9, rate: 0.9 })
    expect(m.trend.slope).toBeGreaterThan(0)
    expect(m.pilot.weeksInRow).toBe(7)
    expect(m.health).toBe('saudavel')
    expect(m.forecast.values).toHaveLength(4)
  })
  it('funil e habituais', () => {
    const m = computeMetrics(raw(10, [0, 0, 0, 0, 0, 0, 0, 4, 4, 4, 4, 1]), today)
    expect(m.funnel.habituais).toBe(4)
    expect(m.funnel.lista).toBe(10)
    expect(m.funnel.ativos7).toBeGreaterThanOrEqual(1)
  })
  it('retenção por semana de entrada', () => {
    const m = computeMetrics(raw(10, [0, 3, 2, 2, 1, 0, 0, 0, 0, 0, 0, 0]), today)
    const c = m.retention.find((r) => r.cohortWeek === weeks[1])!
    expect(c.size).toBe(3)
    expect(c.rates[0]).toBeCloseTo(2 / 3)
  })
  it('soma das turmas', () => {
    const all = mergeRaw([raw(10, [1]), raw(20, [2])])
    expect(all.students).toBe(30)
  })
  it('turma sem alunos', () => {
    expect(computeMetrics(emptyRaw(), today).health).toBe('sem_dados')
  })
})
