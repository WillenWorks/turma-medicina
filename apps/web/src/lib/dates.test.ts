import { describe, expect, it } from 'vitest'
import { daysUntil, formatTime, startOfWeek } from './dates'

describe('dates', () => {
  it('semana começa na segunda', () => {
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30')
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07')
  })
  it('formata hora no fuso de São Paulo', () => {
    expect(formatTime('2026-12-07T11:00:00Z')).toBe('08:00')
  })
  it('conta dias pelo calendário local', () => {
    expect(daysUntil('2026-12-08T01:00:00Z', '2026-12-07')).toBe(0)
    expect(daysUntil('2026-12-08T12:00:00Z', '2026-12-07')).toBe(1)
  })
})
