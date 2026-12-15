import { describe, expect, it } from 'vitest'
import { buildRoleGrants, parseSettings, resolveCohortPolicy } from '../src/lib/cohort-policy'

const env = {
  ALLOWED_EMAIL_DOMAIN: 'unifacvest.edu.br',
  ADMIN_EMAILS: ['admin@unifacvest.edu.br'],
  LIDER_EMAILS: ['lider@unifacvest.edu.br'],
  VICE_LIDER_EMAILS: [],
  DEFAULT_COHORT_SLUG: 't1',
}

describe('configuração por turma', () => {
  it('turma padrão: o que falta vem do .env', () => {
    const p = resolveCohortPolicy({ slug: 't1', name: 'Turma 1', emailDomain: null, settings: { display_name: 'Medicina 2026–2032' } }, env)
    expect(p.emailDomain).toBe('unifacvest.edu.br')
    expect(p.roleGrants.get('admin@unifacvest.edu.br')).toBe('admin')
    expect(p.roleGrants.get('lider@unifacvest.edu.br')).toBe('lider')
    expect(p.displayName).toBe('Medicina 2026–2032')
  })

  it('outra turma: nada do .env vaza; usa o que a turma gravou', () => {
    const p = resolveCohortPolicy(
      { slug: 'med-x', name: 'Medicina X', emailDomain: 'Uni.EDU.br', settings: { lider_emails: ['Ana@uni.edu.br'] } },
      env,
    )
    expect(p.emailDomain).toBe('uni.edu.br')
    expect(p.roleGrants.get('admin@unifacvest.edu.br')).toBeUndefined()
    expect(p.roleGrants.get('ana@uni.edu.br')).toBe('lider')
    expect(p.displayName).toBe('Medicina X')
  })

  it('turma sem domínio definido: ninguém entra', () => {
    expect(resolveCohortPolicy({ slug: 'med-y', name: 'Y', emailDomain: null, settings: {} }, env).emailDomain).toBeNull()
  })

  it('e-mail em duas listas fica com o papel mais alto', () => {
    const g = buildRoleGrants({ admin: ['a@x.br'], lider: ['a@x.br', 'b@x.br'], vice_lider: ['b@x.br'] })
    expect(g.get('a@x.br')).toBe('admin')
    expect(g.get('b@x.br')).toBe('lider')
  })

  it('configuração gravada inválida ignora só o campo ruim', () => {
    const s = parseSettings({ display_name: 'X', admin_emails: ['não é e-mail'], lider_emails: ['ok@x.br'] })
    expect(s.display_name).toBeUndefined()
    expect(s.admin_emails).toEqual([])
    expect(s.lider_emails).toEqual(['ok@x.br'])
    expect(parseSettings(null)).toEqual({ admin_emails: [], lider_emails: [], vice_lider_emails: [] })
  })
})
