import { describe, expect, it } from 'vitest'
import { purgeCutoff, readableDiff, restoreCheck, RESTORE_WINDOW_MS, shortText } from '../src/lib/history-rules'

const now = new Date('2026-12-08T15:00:00Z')
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000)

describe('restoreCheck', () => {
  it('desfaz até 10 minutos depois de apagar', () => {
    expect(restoreCheck(minutesAgo(1), now)).toBe('ok')
    expect(restoreCheck(minutesAgo(10), now)).toBe('ok')
  })
  it('passou do prazo', () => {
    expect(restoreCheck(minutesAgo(11), now)).toBe('expired')
  })
  it('nunca apagado', () => {
    expect(restoreCheck(null, now)).toBe('not_deleted')
  })
})

describe('purgeCutoff', () => {
  it('arquivo só é removido do Storage depois do prazo de desfazer', () => {
    expect(purgeCutoff(now).getTime()).toBe(now.getTime() - RESTORE_WINDOW_MS)
  })
})

describe('readableDiff', () => {
  it('lista só o que mudou, na ordem dos campos, com valores legíveis', () => {
    const before = { título: 'Prova 1', data: 'qui 10/12 08:00', disciplina: 'Anatomia', detalhes: null }
    const after = { título: 'Prova 1', data: 'qui 17/12 08:00', disciplina: 'Anatomia', detalhes: 'Cap. 1 a 3' }
    expect(readableDiff(before, after)).toEqual([
      { field: 'data', before: 'qui 10/12 08:00', after: 'qui 17/12 08:00' },
      { field: 'detalhes', before: null, after: 'Cap. 1 a 3' },
    ])
  })
  it('texto vazio e nulo contam como iguais', () => {
    expect(readableDiff({ detalhes: '' }, { detalhes: null })).toEqual([])
  })
})

describe('shortText', () => {
  it('junta espaços e corta textos longos', () => {
    expect(shortText('  linha 1\n\nlinha 2 ')).toBe('linha 1 linha 2')
    expect(shortText('x'.repeat(100), 10)).toBe('xxxxxxxxx…')
    expect(shortText('   ')).toBeNull()
    expect(shortText(null)).toBeNull()
  })
})
