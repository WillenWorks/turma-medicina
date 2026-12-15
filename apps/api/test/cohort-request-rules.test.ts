import { describe, expect, it } from 'vitest'
import {
  emailDomainOf,
  groupTree,
  isPersonalEmailDomain,
  suggestFreeSlug,
  validateCohortRequest,
  type CohortRequestInput,
} from '../src/lib/cohort-request-rules'

const valid: CohortRequestInput = {
  name: 'Ana Líder',
  email: 'ana@med.exemplo.edu.br',
  institution: 'Faculdade Exemplo',
  course: 'medicina',
  cohortName: 'Medicina 2027/1',
  slug: 'med-exemplo-27',
  termLabel: '2027/1',
  termStartsOn: '2027-02-15',
  groups: ['A', 'B', 'A1', 'A2'],
}

describe('pedido de turma', () => {
  it('aceita um pedido completo', () => {
    expect(validateCohortRequest(valid)).toEqual([])
  })
  it('recusa e-mail pessoal no piloto', () => {
    expect(validateCohortRequest({ ...valid, email: 'ana@gmail.com' })).toContain('email_pessoal')
    expect(validateCohortRequest({ ...valid, email: 'ana@Hotmail.com' })).toContain('email_pessoal')
  })
  it('recusa e-mail inválido', () => {
    expect(validateCohortRequest({ ...valid, email: 'ana' })).toContain('email')
  })
  it('recusa slug fora do formato ou reservado', () => {
    expect(validateCohortRequest({ ...valid, slug: 'Med 27' })).toContain('slug_formato')
    expect(validateCohortRequest({ ...valid, slug: 'dev' })).toContain('slug_reservado')
  })
  it('confere período', () => {
    expect(validateCohortRequest({ ...valid, termLabel: '2027/3' })).toContain('periodo')
    expect(validateCohortRequest({ ...valid, termStartsOn: '2027-02-30' })).toContain('inicio')
  })
  it('confere subturmas', () => {
    expect(validateCohortRequest({ ...valid, groups: [] })).toContain('subturmas')
    expect(validateCohortRequest({ ...valid, groups: ['A', 'A'] })).toContain('subturmas')
    expect(validateCohortRequest({ ...valid, groups: ['turma a'] })).toContain('subturmas')
    expect(validateCohortRequest({ ...valid, groups: Array.from({ length: 13 }, (_, i) => `G${i}`) })).toContain('subturmas')
  })
  it('exige nome, instituição e nome da turma', () => {
    const problems = validateCohortRequest({ ...valid, name: ' ', institution: '', cohortName: '' })
    expect(problems).toEqual(expect.arrayContaining(['nome', 'instituicao', 'nome_turma']))
  })
})

describe('domínio do e-mail', () => {
  it('lê o domínio em minúsculas', () => {
    expect(emailDomainOf('Ana@Med.Exemplo.EDU.br')).toBe('med.exemplo.edu.br')
  })
  it('reconhece domínios pessoais', () => {
    expect(isPersonalEmailDomain('gmail.com')).toBe(true)
    expect(isPersonalEmailDomain('unifacvest.edu.br')).toBe(false)
  })
})

describe('slug livre', () => {
  it('devolve o próprio slug quando livre', () => {
    expect(suggestFreeSlug('med-27', new Set())).toBe('med-27')
  })
  it('acrescenta número quando ocupado ou reservado', () => {
    expect(suggestFreeSlug('med-27', new Set(['med-27', 'med-27-2']))).toBe('med-27-3')
    expect(suggestFreeSlug('dev', new Set())).toBe('dev-2')
  })
})

describe('árvore de subturmas', () => {
  it('liga A1 a A quando A existe', () => {
    expect(groupTree(['A', 'B', 'A1', 'A2', 'C1'])).toEqual([
      { code: 'A', parent: null, kind: 'turma', sortOrder: 0 },
      { code: 'B', parent: null, kind: 'turma', sortOrder: 1 },
      { code: 'A1', parent: 'A', kind: 'subturma', sortOrder: 2 },
      { code: 'A2', parent: 'A', kind: 'subturma', sortOrder: 3 },
      { code: 'C1', parent: null, kind: 'turma', sortOrder: 4 },
    ])
  })
})
