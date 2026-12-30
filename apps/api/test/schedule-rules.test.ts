import { describe, expect, it } from 'vitest'
import { planSlotChange } from '../src/lib/schedule-rules'
import { expandSlots, type SlotRow } from '../src/managers/agenda-manager'

describe('planSlotChange', () => {
  it('edita no lugar quando vale desde o início da linha', () => {
    expect(planSlotChange('2026-11-23', '2026-11-23')).toEqual({ mode: 'in_place' })
    expect(planSlotChange('2026-11-23', '2026-11-01')).toEqual({ mode: 'in_place' })
  })
  it('divide quando a mudança vale a partir de uma data futura', () => {
    expect(planSlotChange('2026-11-23', '2026-12-07')).toEqual({ mode: 'split', closeOn: '2026-12-06' })
  })
})

const slot: SlotRow = {
  id: 's1',
  weekday: 1,
  startTime: '14:00:00',
  endTime: '15:00:00',
  validFrom: '2026-11-23',
  validUntil: null,
  kind: 'teorica',
  notes: null,
  disciplineId: 'd1',
  disciplineName: 'Embriologia Humana',
  disciplineShortName: 'Embriologia',
  color: '#000',
  groupId: 'gA',
  groupCode: 'A',
  roomName: null,
  professorName: 'Alexandre',
  wearItems: null,
}
const FROM = new Date('2026-12-07T03:00:00Z')
const TO = new Date('2026-12-08T03:00:00Z')
const TZ = 'America/Sao_Paulo'

describe('expandSlots com exceções da aula', () => {
  it('sem exceção usa a grade', () => {
    const [item] = expandSlots([slot], FROM, TO, TZ)
    expect(item).toMatchObject({ status: 'normal', groupId: 'gA', slotId: 's1', sessionDate: '2026-12-07', startsAt: '2026-12-07T17:00:00.000Z' })
  })

  it('aplica cancelamento, novo horário, sala e público', () => {
    const overrides = new Map([
      [
        's1:2026-12-07',
        { status: 'cancelada' as const, startTime: '15:00:00', endTime: '16:30:00', audienceGroupId: 'gP1', audienceGroupCode: 'P1', roomName: 'Lab 2', notes: 'Juntas', wearItems: null },
      ],
    ])
    const [item] = expandSlots([slot], FROM, TO, TZ, overrides)
    expect(item).toMatchObject({
      status: 'cancelada',
      startsAt: '2026-12-07T18:00:00.000Z',
      endsAt: '2026-12-07T19:30:00.000Z',
      groupId: 'gP1',
      groupCode: 'P1',
      roomName: 'Lab 2',
      description: 'Juntas',
    })
  })
})
