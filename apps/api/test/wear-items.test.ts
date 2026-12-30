import { normalizeWearItems, sameWearItems, wearItemsOverride, wearItemsText, type WearItem } from '@turma/shared'
import { sessionWearItemsRequest } from '@turma/shared/schemas'
import { describe, expect, it } from 'vitest'
import { changedFields } from '../src/lib/change-rules'
import { expandSlots, type SlotRow } from '../src/managers/agenda-manager'

const LAB: WearItem[] = ['roupa_branca', 'touca', 'mascara']

describe('itens (roupa branca, touca, máscara)', () => {
  it('texto para o aluno', () => {
    expect(wearItemsText(LAB)).toBe('Roupa branca, touca e máscara')
    expect(wearItemsText(['mascara', 'touca'])).toBe('Touca e máscara')
    expect(wearItemsText(['roupa_branca'])).toBe('Roupa branca')
    expect(wearItemsText([])).toBeNull()
    expect(wearItemsText(null)).toBeNull()
    expect(wearItemsText(undefined)).toBeNull()
  })

  it('sem repetição, ordem fixa; não informado é diferente de nada', () => {
    expect(normalizeWearItems(['mascara', 'touca', 'mascara'])).toEqual(['touca', 'mascara'])
    expect(sameWearItems(['mascara', 'touca'], ['touca', 'mascara'])).toBe(true)
    expect(sameWearItems([], null)).toBe(false)
    expect(sameWearItems(null, null)).toBe(true)
  })

  it('ajuste do dia igual à grade volta a acompanhar a grade', () => {
    expect(wearItemsOverride(LAB, LAB)).toBeNull()
    expect(wearItemsOverride([], LAB)).toEqual([])
    expect(wearItemsOverride([], null)).toEqual([])
  })

  it('pedido recusa item desconhecido e normaliza', () => {
    const base = { slotId: '3f0e8a52-7c1b-4d53-9a53-0c6f3f1f8f11', date: '2026-12-01', scope: 'session' }
    expect(sessionWearItemsRequest.parse({ ...base, wearItems: ['touca', 'roupa_branca', 'touca'] }).wearItems).toEqual(['roupa_branca', 'touca'])
    expect(sessionWearItemsRequest.safeParse({ ...base, wearItems: ['capacete'] }).success).toBe(false)
  })

  it('evento: mudar os itens conta como alteração', () => {
    const base = { title: 'Aula extra', description: null, at: new Date(0), disciplineId: null, groupId: null }
    expect(changedFields({ ...base, wearItems: null }, { ...base, wearItems: ['touca'] })).toEqual(['roupa'])
    expect(changedFields(base, { ...base, wearItems: null })).toEqual([])
  })
})

describe('agenda: dia de laboratório e dia teórico da mesma aula', () => {
  const slot: SlotRow = {
    id: 's1', weekday: 2, startTime: '08:00:00', endTime: '10:00:00', validFrom: '2026-11-23', validUntil: null, kind: 'pratica', notes: null,
    disciplineId: 'd1', disciplineName: 'Anatomia Humana', disciplineShortName: 'Anatomia', color: '#000', groupId: null, groupCode: null,
    roomName: null, professorName: null, wearItems: LAB,
  }
  const none = { status: 'normal' as const, startTime: null, endTime: null, audienceGroupId: null, audienceGroupCode: null, roomName: null, notes: null }

  it('vale o da grade, menos no dia ajustado', () => {
    const overrides = new Map([
      ['s1:2026-12-01', { ...none, wearItems: [] }],
      ['s1:2026-12-08', { ...none, wearItems: null }],
    ])
    const items = expandSlots([slot], new Date('2026-11-30T03:00:00Z'), new Date('2026-12-16T03:00:00Z'), 'America/Sao_Paulo', overrides)
    expect(items.map((i) => [i.sessionDate, i.wearItems])).toEqual([['2026-12-01', []], ['2026-12-08', LAB], ['2026-12-15', LAB]])
  })
})
