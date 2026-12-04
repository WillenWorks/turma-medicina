import { describe, expect, it } from 'vitest'
import { checkRoleChange } from '../src/lib/admin-rules'

describe('checkRoleChange', () => {
  it('permite promover um aluno a líder', () => {
    expect(checkRoleChange({ actorId: 'adm', targetId: 'u1', currentRole: 'aluno', newRole: 'lider', adminCount: 1 })).toBeNull()
  })
  it('impede o admin de mudar o próprio papel', () => {
    expect(checkRoleChange({ actorId: 'adm', targetId: 'adm', currentRole: 'admin', newRole: 'aluno', adminCount: 2 })).toMatch(/próprio/)
  })
  it('impede rebaixar o último admin', () => {
    expect(checkRoleChange({ actorId: 'adm', targetId: 'u2', currentRole: 'admin', newRole: 'lider', adminCount: 1 })).toMatch(/último admin/)
  })
  it('permite rebaixar um admin quando há outro', () => {
    expect(checkRoleChange({ actorId: 'adm', targetId: 'u2', currentRole: 'admin', newRole: 'aluno', adminCount: 2 })).toBeNull()
  })
})
