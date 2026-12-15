import { describe, expect, it } from 'vitest'
import { hashInviteToken, inviteExpiry, inviteState, inviteUrl, newInviteToken, INVITE_MAX_DAYS } from '../src/lib/invite-rules'

const now = new Date('2027-03-01T12:00:00Z')
const base = { expiresAt: new Date('2027-03-10T00:00:00Z'), maxUses: 10, uses: 0, revokedAt: null }

describe('convite', () => {
  it('token aleatório e hash estável', () => {
    const t = newInviteToken()
    expect(t).toMatch(/^[A-Za-z0-9_-]{24}$/)
    expect(newInviteToken()).not.toBe(t)
    expect(hashInviteToken(` ${t} `)).toBe(hashInviteToken(t))
  })
  it('estado: revogado > expirado > esgotado > ativo', () => {
    expect(inviteState(base, now)).toBe('ativo')
    expect(inviteState({ ...base, uses: 10 }, now)).toBe('esgotado')
    expect(inviteState({ ...base, expiresAt: now }, now)).toBe('expirado')
    expect(inviteState({ ...base, revokedAt: now, expiresAt: now }, now)).toBe('revogado')
  })
  it('validade entre 1 e o máximo de dias', () => {
    expect(inviteExpiry(undefined, now).toISOString()).toBe('2027-03-15T12:00:00.000Z')
    expect(inviteExpiry(0, now).toISOString()).toBe('2027-03-02T12:00:00.000Z')
    expect(inviteExpiry(999, now).getTime() - now.getTime()).toBe(INVITE_MAX_DAYS * 86_400_000)
  })
  it('link no endereço da turma', () => {
    expect(inviteUrl('turma-21.plataforma.memorymed.cloud', 'abc')).toBe('https://turma-21.plataforma.memorymed.cloud/?convite=abc')
    expect(inviteUrl('localhost:5173', 'abc')).toBe('http://localhost:5173/?convite=abc')
  })
})
