import { describe, expect, it } from 'vitest'
import { dayBefore, nextTermDefaults, rootCode, validateAdvance } from '../src/lib/term-rules'

const current = { label: '1º período', periodNumber: 1, startsOn: '2026-08-01' }

describe('passagem de período', () => {
  it('sugere o próximo período', () => {
    expect(nextTermDefaults(current)).toEqual({ label: '2º período', periodNumber: 2 })
    expect(rootCode(2)).toBe('P2')
  })
  it('aceita data depois do início do período atual', () => {
    expect(validateAdvance(current, { label: '2º período', startsOn: '2027-02-01' })).toEqual([])
  })
  it('recusa rótulo vazio, data inválida ou anterior', () => {
    expect(validateAdvance(current, { label: ' ', startsOn: '2027-02-30' })).toEqual(['rotulo', 'data'])
    expect(validateAdvance(current, { label: '2º', startsOn: '2026-08-01' })).toEqual(['data_anterior'])
  })
  it('não passa do último período', () => {
    expect(validateAdvance({ ...current, periodNumber: 16 }, { label: 'x2', startsOn: '2030-01-01' })).toContain('ultimo')
  })
  it('fim do período anterior é o dia antes do novo', () => {
    expect(dayBefore('2027-03-01')).toBe('2027-02-28')
  })
})
