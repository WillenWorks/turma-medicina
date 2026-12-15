import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from './content'
import { localizeHelp } from './localize'

const text = (topics: typeof HELP_TOPICS) => JSON.stringify(topics)

describe('localizeHelp', () => {
  it('turma padrão vê o texto original', () => {
    expect(localizeHelp(HELP_TOPICS, { emailDomain: 'unifacvest.edu.br', isDefault: true })).toBe(HELP_TOPICS)
  })

  it('outra turma não vê Unifacvest e vê o próprio domínio', () => {
    const out = text(localizeHelp(HELP_TOPICS, { emailDomain: 'uniplac.edu.br', isDefault: false }))
    expect(out.toLowerCase()).not.toContain('unifacvest')
    expect(out).toContain('@uniplac.edu.br')
    expect(out).not.toContain('Willen')
  })

  it('turma sem domínio próprio', () => {
    const out = text(localizeHelp(HELP_TOPICS, { emailDomain: null, isDefault: false }))
    expect(out.toLowerCase()).not.toContain('unifacvest')
    expect(out).not.toContain('()')
  })
})
