import { describe, expect, it } from 'vitest'
import { expandSlots, groupScope, type SlotRow } from '../src/managers/agenda-manager'

const slot: SlotRow = {
  id: 's1',
  weekday: 2,
  startTime: '08:00:00',
  endTime: '10:00:00',
  validFrom: '2026-11-23',
  validUntil: null,
  kind: 'teorica',
  notes: null,
  disciplineId: 'd1',
  disciplineName: 'Anatomia Humana',
  disciplineShortName: 'Anatomia',
  color: '#0F5A48',
  groupId: null,
  groupCode: null,
  roomName: null,
  professorName: 'Susan',
  wearItems: null,
}

describe('expandSlots', () => {
  it('gera uma ocorrência por terça dentro do intervalo', () => {
    const items = expandSlots([slot], new Date('2026-11-30T03:00:00Z'), new Date('2026-12-14T03:00:00Z'), 'America/Sao_Paulo')
    expect(items.map((i) => i.startsAt)).toEqual(['2026-12-01T11:00:00.000Z', '2026-12-08T11:00:00.000Z'])
    expect(items[0]?.id).toBe('s1:2026-12-01')
  })

  it('respeita valid_from e valid_until', () => {
    const limited = { ...slot, validFrom: '2026-12-02', validUntil: '2026-12-09' }
    const items = expandSlots([limited], new Date('2026-11-30T03:00:00Z'), new Date('2026-12-21T03:00:00Z'), 'America/Sao_Paulo')
    expect(items.map((i) => i.startsAt)).toEqual(['2026-12-08T11:00:00.000Z'])
  })

  it('usa o rótulo "Área Verde" quando não há disciplina', () => {
    const verde = { ...slot, kind: 'area_verde' as const, disciplineId: null, disciplineName: null, disciplineShortName: null }
    const items = expandSlots([verde], new Date('2026-11-30T03:00:00Z'), new Date('2026-12-02T03:00:00Z'), 'America/Sao_Paulo')
    expect(items[0]?.title).toBe('Área Verde')
  })
})

describe('groupScope', () => {
  const groups = [
    { id: 'p1', parentId: null },
    { id: 'a', parentId: 'p1' },
    { id: 'a1', parentId: 'a' },
    { id: 'a2', parentId: 'a' },
  ]
  it('inclui o grupo e todos os ancestrais, mas não os irmãos', () => {
    expect([...groupScope(['a1'], groups)].sort()).toEqual(['a', 'a1', 'p1'])
  })
})
