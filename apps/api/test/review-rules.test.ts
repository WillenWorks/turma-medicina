import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, resolvePreferences } from '@turma/shared'
import { preferencesRequest } from '@turma/shared/schemas'
import { dueReviews, isReviewable, reviewKey, reviewRange, reviewUnits, type ClassOccurrence } from '../src/lib/review-rules'

const occ = (over: Partial<ClassOccurrence>): ClassOccurrence => ({
  disciplineId: 'anat',
  disciplineShortName: 'Anatomia',
  color: '#B4532A',
  sessionDate: '2026-12-01',
  slotId: 's1',
  startsAt: '2026-12-01T11:00:00Z',
  status: 'normal',
  ...over,
})

describe('unidades de revisão', () => {
  it('junta as aulas da mesma disciplina no mesmo dia e guarda a primeira aula do dia', () => {
    const units = reviewUnits(
      [occ({ slotId: 's2', startsAt: '2026-12-01T13:00:00Z' }), occ({ slotId: 's1', startsAt: '2026-12-01T11:00:00Z' }), occ({ disciplineId: 'hist', disciplineShortName: 'Histologia' })],
      '2026-12-08',
    )
    expect(units).toHaveLength(2)
    expect(units.find((u) => u.disciplineId === 'anat')?.slotId).toBe('s1')
  })

  it('aula cancelada, sem disciplina (Área Verde) ou de hoje/futuro não entra', () => {
    const units = reviewUnits(
      [occ({ status: 'cancelada' }), occ({ disciplineId: null }), occ({ sessionDate: '2026-12-08' }), occ({ sessionDate: '2026-12-09' })],
      '2026-12-08',
    )
    expect(units).toEqual([])
  })
})

describe('revisões de hoje', () => {
  const today = '2026-12-08'
  const units = reviewUnits(
    [
      occ({ sessionDate: '2026-12-07' }), // 1d vence hoje
      occ({ disciplineId: 'hist', disciplineShortName: 'Histologia', sessionDate: '2026-12-01', slotId: 'h1' }), // 7d vence hoje
      occ({ disciplineId: 'fisio', disciplineShortName: 'Fisiologia', sessionDate: '2026-11-07', slotId: 'f1' }), // 30d venceu 07/12 (atrasada 1 dia)
      occ({ disciplineId: 'embrio', disciplineShortName: 'Embriologia', sessionDate: '2026-12-04', slotId: 'e1' }), // 1d venceu 05/12: fora da folga de 2 dias
    ],
    today,
  )

  it('mostra o que vence hoje (1 dia → 1 semana → 1 mês) e depois os atrasados de até 2 dias', () => {
    const { items, more } = dueReviews(units, today, ['1d', '7d', '30d'], new Set())
    expect(items.map((i) => `${i.disciplineShortName}:${i.step}:${i.overdue}`)).toEqual(['Anatomia:1d:false', 'Histologia:7d:false', 'Fisiologia:30d:true'])
    expect(items[2]?.dueDate).toBe('2026-12-07')
    expect(more).toBe(0)
  })

  it('o que a pessoa já marcou some; marcar uma etapa não apaga outra', () => {
    const done = new Set([reviewKey('anat', '2026-12-07', '1d')])
    const { items } = dueReviews(units, today, ['1d', '7d', '30d'], done)
    expect(items.map((i) => i.disciplineShortName)).not.toContain('Anatomia')
    expect(dueReviews(units, '2026-12-14', ['7d'], done).items.map((i) => `${i.disciplineShortName}:${i.step}`)).toContain('Anatomia:7d')
  })

  it('respeita as etapas escolhidas', () => {
    expect(dueReviews(units, today, ['7d'], new Set()).items.map((i) => i.step)).toEqual(['7d'])
    expect(dueReviews(units, today, [], new Set()).items).toEqual([])
  })

  it('mostra no máximo 8 e conta o resto', () => {
    const many = reviewUnits(
      Array.from({ length: 11 }, (_, i) => occ({ disciplineId: `d${i}`, disciplineShortName: `D${String(i).padStart(2, '0')}`, sessionDate: '2026-12-07' })),
      today,
    )
    const { items, more } = dueReviews(many, today, ['1d'], new Set())
    expect(items).toHaveLength(8)
    expect(more).toBe(3)
  })

  it('período de aulas consultado cobre a etapa mais longa + folga', () => {
    expect(reviewRange('2026-12-08', ['1d', '7d', '30d'])).toEqual({ from: '2026-11-06', to: '2026-12-07' })
    expect(reviewRange('2026-12-08', ['1d'])).toEqual({ from: '2026-12-05', to: '2026-12-07' })
    expect(reviewRange('2026-12-08', [])).toBeNull()
  })

  it('só dá para marcar revisão de aula que a pessoa teve e que já venceu', () => {
    expect(isReviewable(units, 'hist', '2026-12-01', '7d', today)).toBe(true)
    expect(isReviewable(units, 'hist', '2026-12-01', '30d', today)).toBe(false) // vence só em 31/12
    expect(isReviewable(units, 'outra', '2026-12-01', '1d', today)).toBe(false)
  })
})

describe('preferências de estudo', () => {
  it('padrão: ligado com as três etapas; valores inválidos voltam ao padrão', () => {
    expect(DEFAULT_PREFERENCES.study).toEqual({ reviews: true, steps: ['1d', '7d', '30d'] })
    expect(resolvePreferences({ study: { reviews: false, steps: ['30d', 'xx', '1d'] } }).study).toEqual({ reviews: false, steps: ['1d', '30d'] })
    expect(resolvePreferences({ study: 'lixo' }).study).toEqual(DEFAULT_PREFERENCES.study)
  })

  it('pedido de preferências aceita o bloco de estudo completo', () => {
    expect(preferencesRequest.parse({ study: { reviews: true, steps: ['7d'] } })).toEqual({ study: { reviews: true, steps: ['7d'] } })
    expect(preferencesRequest.safeParse({ study: { reviews: true, steps: ['2d'] } }).success).toBe(false)
  })
})
