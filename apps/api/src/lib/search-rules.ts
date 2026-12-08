export const SEARCH_MIN_CHARS = 2
const SEARCH_MAX_CHARS = 100
export const SEARCH_LIMIT_PER_TYPE = 20

/** Termo limpo ou null se curto demais para buscar. */
export function normalizeSearchTerm(raw: string): string | null {
  const term = raw.trim().replace(/\s+/g, ' ').slice(0, SEARCH_MAX_CHARS)
  return term.length >= SEARCH_MIN_CHARS ? term : null
}

const MAX_WORDS = 5

/** Cada palavra precisa aparecer no item, em qualquer ordem ("citologia ze" acha "Prova de Citologia — Zé"). */
export const searchWords = (term: string) => [...new Set(term.toLowerCase().split(' ').filter(Boolean))].slice(0, MAX_WORDS)

/** "contém", com os curingas do LIKE escapados (a barra é o escape padrão do Postgres). */
export const likePattern = (term: string) => `%${term.replace(/[\\%_]/g, (c) => '\\' + c)}%`
