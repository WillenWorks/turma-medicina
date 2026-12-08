import type { HelpItem, HelpTopic } from './content'

export const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export type HelpHit = HelpItem & { topicId: string; topicTitle: string }

/** Todas as palavras da busca precisam aparecer (pergunta, resposta ou palavras-chave), sem ligar para acento. */
export function searchHelp(topics: HelpTopic[], query: string): HelpHit[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  const all = topics.flatMap((t) => t.items.map((i) => ({ ...i, topicId: t.id, topicTitle: t.title })))
  if (words.length === 0) return all
  return all.filter((i) => {
    const haystack = fold(`${i.q} ${i.a.join(' ')} ${i.keywords ?? ''} ${i.topicTitle}`)
    return words.every((w) => haystack.includes(w))
  })
}
