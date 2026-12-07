import { describe, expect, it } from 'vitest'
import { canSeeGroup, effectiveScope } from '../src/lib/scope-rules'

const MINE = ['p1', 'a', 'a1']

describe('effectiveScope', () => {
  it('aluno vê só a própria turma, mesmo pedindo "todas"', () => {
    expect(effectiveScope('aluno', 'all', MINE)).toEqual(MINE)
  })
  it('liderança pode ver a turma toda', () => {
    expect(effectiveScope('lider', 'all', MINE)).toBeNull()
    expect(effectiveScope('vice_lider', 'all', MINE)).toBeNull()
    expect(effectiveScope('admin', 'all', MINE)).toBeNull()
  })
  it('liderança também pode escolher ver só a própria turma', () => {
    expect(effectiveScope('lider', 'mine', MINE)).toEqual(MINE)
  })
})

describe('canSeeGroup', () => {
  it('aluno não vê item de outra subturma; liderança vê', () => {
    expect(canSeeGroup('aluno', MINE, 'b1')).toBe(false)
    expect(canSeeGroup('vice_lider', MINE, 'b1')).toBe(true)
  })
  it('item sem turma (todo o período) é de todos', () => {
    expect(canSeeGroup('aluno', MINE, null)).toBe(true)
  })
  it('conta sem matrícula (escopo nulo) vê tudo', () => {
    expect(canSeeGroup('aluno', null, 'b1')).toBe(true)
  })
})
