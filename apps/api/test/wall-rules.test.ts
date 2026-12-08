import { describe, expect, it } from 'vitest'
import {
  canPin,
  formatSpace,
  isWallGroupKind,
  parseSpace,
  purgeDue,
  studyGroupEnd,
  studyGroupIdleWarningDue,
  visiblePostBody,
  WALL_DELETED_PURGE_DAYS,
} from '../src/lib/wall-rules'

const ID = '0b8a5c1e-1111-4222-8333-944455556666'
const now = new Date('2026-12-08T15:00:00Z')
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)

describe('espaço do mural', () => {
  it('lê e escreve "g:" (turma/divisão) e "s:" (grupo de estudo)', () => {
    expect(parseSpace(`g:${ID}`)).toEqual({ type: 'group', id: ID })
    expect(parseSpace(`S:${ID.toUpperCase()}`)).toEqual({ type: 'study', id: ID })
    expect(parseSpace('x:abc')).toBeNull()
    expect(parseSpace(`g:${ID}:extra`)).toBeNull()
    expect(formatSpace({ type: 'study', id: ID })).toBe(`s:${ID}`)
  })

  it('só turma, subturma e divisão têm mural (o período não)', () => {
    expect(isWallGroupKind('turma')).toBe(true)
    expect(isWallGroupKind('subturma')).toBe(true)
    expect(isWallGroupKind('divisao')).toBe(true)
    expect(isWallGroupKind('periodo')).toBe(false)
  })
})

describe('fim do grupo de estudo', () => {
  const base = { createdAt: daysAgo(100), closedAt: null, endsOn: null as string | null }

  it('com data de fim: termina no fim daquele dia (horário de Brasília)', () => {
    const end = studyGroupEnd({ ...base, endsOn: '2026-12-08' }, null, now)
    expect(end.ended).toBe(false)
    expect(end.endedAt?.toISOString()).toBe('2026-12-09T03:00:00.000Z')
    expect(studyGroupEnd({ ...base, endsOn: '2026-12-07' }, null, now).ended).toBe(true)
  })

  it('encerrado à mão: vale a hora do encerramento', () => {
    const end = studyGroupEnd({ ...base, endsOn: '2027-01-30', closedAt: daysAgo(1) }, null, now)
    expect(end).toEqual({ ended: true, endedAt: daysAgo(1) })
  })

  it('sem data: encerra 60 dias depois da última postagem (ou da criação)', () => {
    expect(studyGroupEnd(base, daysAgo(59), now).ended).toBe(false)
    expect(studyGroupEnd(base, daysAgo(61), now)).toEqual({ ended: true, endedAt: daysAgo(1) })
    expect(studyGroupEnd({ ...base, createdAt: daysAgo(70) }, null, now).ended).toBe(true)
  })

  it('avisa 7 dias antes de encerrar por falta de uso, uma vez só', () => {
    expect(studyGroupIdleWarningDue({ ...base, idleWarnedAt: null }, daysAgo(52), now)).toBe(false)
    expect(studyGroupIdleWarningDue({ ...base, idleWarnedAt: null }, daysAgo(54), now)).toBe(true)
    expect(studyGroupIdleWarningDue({ ...base, idleWarnedAt: daysAgo(1) }, daysAgo(54), now)).toBe(false)
    // Aviso antigo (antes da última postagem) não conta: a contagem recomeçou.
    expect(studyGroupIdleWarningDue({ ...base, idleWarnedAt: daysAgo(60) }, daysAgo(54), now)).toBe(true)
    expect(studyGroupIdleWarningDue({ ...base, endsOn: '2027-01-01', idleWarnedAt: null }, daysAgo(54), now)).toBe(false)
  })
})

describe('exclusão definitiva (LGPD)', () => {
  it(`apagado/removido: some de vez em ${WALL_DELETED_PURGE_DAYS} dias; grupo encerrado: 6 meses`, () => {
    expect(purgeDue('deleted', daysAgo(29), now)).toBe(false)
    expect(purgeDue('deleted', daysAgo(31), now)).toBe(true)
    expect(purgeDue('ended', daysAgo(170), now)).toBe(false)
    expect(purgeDue('ended', daysAgo(190), now)).toBe(true)
  })
})

describe('postagem', () => {
  it('no máximo 3 fixadas por mural', () => {
    expect(canPin(2)).toBe(true)
    expect(canPin(3)).toBe(false)
  })

  it('oculta para revisão: só a autora continua vendo o texto', () => {
    const post = { userId: 'autora', body: 'texto', hiddenAt: now }
    expect(visiblePostBody(post, 'autora')).toBe('texto')
    expect(visiblePostBody(post, 'outra')).toBeNull()
    expect(visiblePostBody({ ...post, hiddenAt: null }, 'outra')).toBe('texto')
  })
})
