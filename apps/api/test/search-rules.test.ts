import { describe, expect, it } from 'vitest'
import { likePattern, normalizeSearchTerm, searchWords } from '../src/lib/search-rules'

describe('busca', () => {
  it('normaliza espaços e exige 2 letras', () => {
    expect(normalizeSearchTerm('  prova   de  anatomia ')).toBe('prova de anatomia')
    expect(normalizeSearchTerm(' a ')).toBeNull()
    expect(normalizeSearchTerm('')).toBeNull()
  })
  it('limita o tamanho', () => {
    expect(normalizeSearchTerm('x'.repeat(300))?.length).toBe(100)
  })
  it('separa em palavras (até 5), sem repetir', () => {
    expect(searchWords('citologia ze')).toEqual(['citologia', 'ze'])
    expect(searchWords('Prova prova de')).toEqual(['prova', 'de'])
    expect(searchWords('a b c d e f g')).toHaveLength(5)
  })
  it('escapa curingas do LIKE', () => {
    expect(likePattern(String.raw`100%_a\b`)).toBe(String.raw`%100\%\_a\\b%`)
  })
})
