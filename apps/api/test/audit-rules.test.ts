import { describe, expect, it } from 'vitest'
import { auditAction, auditTarget } from '../src/lib/audit-rules'

describe('registro de ações', () => {
  it('só as rotas de administração entram', () => {
    expect(auditAction('post', '/admin/users/role?id=x')).toBe('POST /admin/users/role')
    expect(auditAction('POST', '/terms/advance')).toBe('POST /terms/advance')
    expect(auditAction('GET', '/admin/users')).toBeNull()
    expect(auditAction('POST', '/tasks/create')).toBeNull()
  })
  it('alvo só quando é um id', () => {
    expect(auditTarget({ id: '5b1e1c7e-1111-4222-8333-444455556666' })).toBe('5b1e1c7e-1111-4222-8333-444455556666')
    expect(auditTarget({ id: "1'; drop" })).toBeNull()
    expect(auditTarget(undefined)).toBeNull()
  })
})
