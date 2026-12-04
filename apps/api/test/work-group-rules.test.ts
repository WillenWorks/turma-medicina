import { describe, expect, it } from 'vitest'
import { canCreateGroup, canEditGroup, canRemoveMember, nextGroupName, planMembers } from '../src/lib/work-group-rules'

describe('planMembers', () => {
  const eligible = new Set(['w', 'a', 'b', 'c', 'd'])
  const takenBy = new Map([['c', 'g2']])

  it('aceita alunos livres da aula', () => {
    const r = planMembers({ requested: ['w', 'a'], eligible, takenBy, targetGroupId: null, currentSize: 0, maxSize: 8 })
    expect(r.accepted).toEqual(['w', 'a'])
    expect(r.rejected).toEqual([])
  })

  it('recusa quem já está em outro grupo e quem não está nesta aula', () => {
    const r = planMembers({ requested: ['w', 'c', 'x'], eligible, takenBy, targetGroupId: null, currentSize: 0, maxSize: 8 })
    expect(r.accepted).toEqual(['w'])
    expect(r.rejected).toEqual([
      { studentId: 'c', reason: 'in_other_group' },
      { studentId: 'x', reason: 'not_in_session' },
    ])
  })

  it('ignora quem já é do próprio grupo e repetições', () => {
    const r = planMembers({ requested: ['c', 'a', 'a'], eligible, takenBy, targetGroupId: 'g2', currentSize: 1, maxSize: 8 })
    expect(r.accepted).toEqual(['a'])
    expect(r.rejected).toEqual([])
  })

  it('respeita o tamanho máximo', () => {
    const r = planMembers({ requested: ['a', 'b', 'd'], eligible, takenBy, targetGroupId: 'g1', currentSize: 6, maxSize: 8 })
    expect(r.accepted).toEqual(['a', 'b'])
    expect(r.rejected).toEqual([{ studentId: 'd', reason: 'group_full' }])
  })
})

describe('permissões de grupo', () => {
  it('aluno cria grupo só se incluir a si mesmo', () => {
    expect(canCreateGroup({ isPublisher: false, myStudentId: 'w', requested: ['a', 'b'], sessionPast: false })).toBe('must_include_self')
    expect(canCreateGroup({ isPublisher: false, myStudentId: 'w', requested: ['w', 'a'], sessionPast: false })).toBeNull()
  })
  it('aluno sem matrícula vinculada não cria grupo', () => {
    expect(canCreateGroup({ isPublisher: false, myStudentId: null, requested: ['a'], sessionPast: false })).toBe('must_include_self')
  })
  it('aula passada fica somente leitura para aluno, não para líder', () => {
    expect(canCreateGroup({ isPublisher: false, myStudentId: 'w', requested: ['w'], sessionPast: true })).toBe('session_past')
    expect(canCreateGroup({ isPublisher: true, myStudentId: null, requested: ['a'], sessionPast: true })).toBeNull()
  })
  it('só membro (ou líder) edita o grupo', () => {
    expect(canEditGroup({ isPublisher: false, isMember: true, sessionPast: false })).toBe(true)
    expect(canEditGroup({ isPublisher: false, isMember: false, sessionPast: false })).toBe(false)
    expect(canEditGroup({ isPublisher: true, isMember: false, sessionPast: true })).toBe(true)
  })
  it('qualquer um pode sair do próprio grupo; membro pode tirar colega', () => {
    expect(canRemoveMember({ isPublisher: false, isMember: false, isSelf: true, sessionPast: false })).toBe(true)
    expect(canRemoveMember({ isPublisher: false, isMember: true, isSelf: false, sessionPast: false })).toBe(true)
    expect(canRemoveMember({ isPublisher: false, isMember: false, isSelf: false, sessionPast: false })).toBe(false)
  })
})

describe('nextGroupName', () => {
  it('usa o menor número livre', () => {
    expect(nextGroupName([])).toBe('Grupo 1')
    expect(nextGroupName(['Grupo 1', 'Grupo 3'])).toBe('Grupo 2')
  })
})
