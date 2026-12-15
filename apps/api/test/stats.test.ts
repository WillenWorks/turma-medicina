import { describe, expect, it } from 'vitest'
import { healthOf, holtForecast, lastWeeks, linearRegression, trailingWeeksAtOrAbove, weekStart, wilson } from '../src/lib/stats'

describe('estatística do painel', () => {
  it('regressão linear exata', () => {
    const r = linearRegression([1, 3, 5, 7])
    expect(r.slope).toBeCloseTo(2)
    expect(r.intercept).toBeCloseTo(1)
    expect(r.r2).toBeCloseTo(1)
    expect(r.slopeCi![0]).toBeCloseTo(2)
  })
  it('intervalo da inclinação cobre zero quando é ruído', () => {
    const r = linearRegression([0.5, 0.7, 0.4, 0.6, 0.5, 0.6])
    expect(r.slopeCi![0]).toBeLessThan(0)
    expect(r.slopeCi![1]).toBeGreaterThan(0)
  })
  it('Holt segue a tendência e o intervalo abre com o horizonte', () => {
    const f = holtForecast([0.1, 0.2, 0.3, 0.4, 0.5], 3, { min: 0, max: 1 })
    expect(f.values[0]).toBeGreaterThan(0.5)
    expect(f.upper[2]! - f.lower[2]!).toBeGreaterThanOrEqual(f.upper[0]! - f.lower[0]!)
    expect(Math.max(...f.upper)).toBeLessThanOrEqual(1)
  })
  it('Wilson para proporções', () => {
    const [lo, hi] = wilson(35, 50)
    expect(lo).toBeCloseTo(0.562, 2)
    expect(hi).toBeCloseTo(0.809, 2)
    expect(wilson(0, 0)).toEqual([0, 0])
  })
  it('semanas seguidas na meta', () => {
    expect(trailingWeeksAtOrAbove([0.8, 0.5, 0.7, 0.75, 0.9], 0.7)).toBe(3)
  })
  it('situação da turma', () => {
    const flat = linearRegression([0.7, 0.72, 0.71, 0.73])
    expect(healthOf({ students: 50, lastRate: 0.75, trend: flat })).toBe('saudavel')
    expect(healthOf({ students: 50, lastRate: 0.55, trend: flat })).toBe('atencao')
    expect(healthOf({ students: 50, lastRate: 0.3, trend: flat })).toBe('risco')
    expect(healthOf({ students: 50, lastRate: 0.6, trend: linearRegression([0.9, 0.8, 0.7, 0.6]) })).toBe('risco')
    expect(healthOf({ students: 0, lastRate: 0, trend: flat })).toBe('sem_dados')
  })
  it('semanas começam na segunda', () => {
    expect(weekStart('2026-12-15')).toBe('2026-12-14')
    expect(weekStart('2026-12-13')).toBe('2026-12-07')
    expect(lastWeeks('2026-12-15', 3)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14'])
  })
})
