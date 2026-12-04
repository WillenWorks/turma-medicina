import { describe, expect, it } from 'vitest'
import { localDateInZone, localToUtc, addDays, isoWeekday } from '@turma/shared'

const TZ = 'America/Sao_Paulo'

describe('localToUtc', () => {
  it('converte 08:00 em São Paulo para 11:00Z', () => {
    expect(localToUtc('2026-12-07', '08:00', TZ).toISOString()).toBe('2026-12-07T11:00:00.000Z')
  })
})

describe('localDateInZone', () => {
  it('usa a data local, não a UTC (01:30Z ainda é o dia anterior em SP)', () => {
    expect(localDateInZone(new Date('2026-12-08T01:30:00Z'), TZ)).toBe('2026-12-07')
  })
})

describe('helpers de data', () => {
  it('soma dias atravessando o mês', () => {
    expect(addDays('2026-11-30', 2)).toBe('2026-12-02')
  })
  it('calcula dia da semana ISO (segunda = 1, domingo = 7)', () => {
    expect(isoWeekday('2026-12-07')).toBe(1)
    expect(isoWeekday('2026-12-06')).toBe(7)
  })
})
