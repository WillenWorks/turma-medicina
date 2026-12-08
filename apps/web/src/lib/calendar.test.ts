import { describe, expect, it } from 'vitest'
import { groupByDay, layoutLanes, monthGrid, navigate, timelinePosition, viewRange } from './calendar'

describe('monthGrid', () => {
  it('6 semanas começando na segunda; marca os dias de fora do mês', () => {
    const grid = monthGrid('2026-12-08')
    expect(grid).toHaveLength(42)
    expect(grid[0]).toEqual({ date: '2026-11-30', inMonth: false }) // 1º/12/2026 é terça
    expect(grid[1]).toEqual({ date: '2026-12-01', inMonth: true })
    expect(grid[41]).toEqual({ date: '2027-01-10', inMonth: false })
  })

  it('mês que começa na segunda não ganha semana vazia no início', () => {
    expect(monthGrid('2027-02-15')[0]).toEqual({ date: '2027-02-01', inMonth: true })
  })
})

describe('viewRange', () => {
  it('cada visão pede só o intervalo que mostra (≤ 62 dias)', () => {
    expect(viewRange('dia', '2026-12-08')).toEqual({ start: '2026-12-08', days: 1 })
    expect(viewRange('semana', '2026-12-10')).toEqual({ start: '2026-12-07', days: 7 })
    expect(viewRange('mes', '2026-12-08')).toEqual({ start: '2026-11-30', days: 42 })
    expect(viewRange('lista', '2026-12-08')).toEqual({ start: '2026-12-08', days: 14 })
  })
})

describe('navigate', () => {
  it('anda um dia, uma semana, um mês ou duas semanas', () => {
    expect(navigate('dia', '2026-12-08', 1)).toBe('2026-12-09')
    expect(navigate('semana', '2026-12-08', -1)).toBe('2026-12-01')
    expect(navigate('mes', '2026-01-31', 1)).toBe('2026-02-01')
    expect(navigate('mes', '2026-12-08', -1)).toBe('2026-11-01')
    expect(navigate('lista', '2026-12-08', 1)).toBe('2026-12-22')
  })
})

describe('timelinePosition', () => {
  const day = { startHour: 7, endHour: 23 } // 16 h de linha do tempo
  it('converte horário em posição e altura percentuais', () => {
    expect(timelinePosition('07:00', '09:00', day)).toEqual({ top: 0, height: 12.5 })
    expect(timelinePosition('15:00', null, day)).toEqual({ top: 50, height: 6.25 / 2 }) // sem fim → 30 min
  })
  it('corta o que passa das bordas e garante altura mínima', () => {
    expect(timelinePosition('06:00', '08:00', day)).toEqual({ top: 0, height: 6.25 })
    expect(timelinePosition('22:30', '23:59', day)).toEqual({ top: 96.875, height: 3.125 })
    expect(timelinePosition('10:00', '10:05', day).height).toBeGreaterThanOrEqual(2)
  })
})

describe('groupByDay', () => {
  it('agrupa por dia local, mantendo a ordem, e omite filtrados', () => {
    const items = [
      { id: 'a', startsAt: '2026-12-08T13:00:00Z', disciplineId: 'x' },
      { id: 'b', startsAt: '2026-12-09T02:30:00Z', disciplineId: 'y' }, // 23h30 do dia 8 em São Paulo
      { id: 'c', startsAt: '2026-12-09T12:00:00Z', disciplineId: 'x' },
    ]
    const all = groupByDay(items)
    expect([...all.keys()]).toEqual(['2026-12-08', '2026-12-09'])
    expect(all.get('2026-12-08')?.map((i) => i.id)).toEqual(['a', 'b'])
    expect([...groupByDay(items, 'x').values()].flat().map((i) => i.id)).toEqual(['a', 'c'])
  })
})

describe('layoutLanes', () => {
  it('lado a lado quando se sobrepõem; largura cheia quando sozinhos', () => {
    const lanes = layoutLanes([
      { start: 540, end: 600 }, // 9h–10h
      { start: 570, end: 660 }, // 9h30–11h
      { start: 600, end: 660 }, // 10h–11h (reaproveita a coluna do primeiro)
      { start: 720, end: 780 }, // 12h–13h
    ])
    expect(lanes).toEqual([
      { lane: 0, lanes: 2 },
      { lane: 1, lanes: 2 },
      { lane: 0, lanes: 2 },
      { lane: 0, lanes: 1 },
    ])
  })
})
