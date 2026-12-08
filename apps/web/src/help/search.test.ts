import { describe, expect, it } from 'vitest'
import { HELP_TOPICS } from './content'
import { searchHelp } from './search'

describe('central de ajuda', () => {
  it('cada pergunta tem id único (vira link /ajuda#id)', () => {
    const ids = HELP_TOPICS.flatMap((t) => t.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true)
  })

  it('busca ignora acentos e maiúsculas e procura também na resposta', () => {
    const hits = searchHelp(HELP_TOPICS, 'SENHA')
    expect(hits.length).toBeGreaterThan(0)
    expect(searchHelp(HELP_TOPICS, 'notificacao').length).toBeGreaterThan(0)
    expect(searchHelp(HELP_TOPICS, 'denuncia').some((h) => h.id === 'mural-denunciar')).toBe(true)
  })

  it('todas as palavras precisam aparecer; busca vazia não filtra', () => {
    expect(searchHelp(HELP_TOPICS, 'senha zzzzqqq')).toEqual([])
    expect(searchHelp(HELP_TOPICS, '  ').length).toBe(HELP_TOPICS.flatMap((t) => t.items).length)
  })
})
