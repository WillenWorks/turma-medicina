// Vínculos professor ↔ disciplina (spec 0021): a tela manda a lista completa desejada; aqui decide o que entra e o que sai.

export interface LinkKey {
  disciplineId: string
  groupId: string | null
}

export interface CurrentLink extends LinkKey {
  id: string
}

const keyOf = (l: LinkKey) => `${l.disciplineId}|${l.groupId ?? ''}`

/**
 * Compara os vínculos atuais com os desejados. Vínculos repetidos (na lista ou no banco) contam uma vez só;
 * duplicatas que já existam no banco saem. Quem continua não é recriado (preserva o histórico da linha).
 */
export function diffLinks(current: CurrentLink[], wanted: LinkKey[]): { add: LinkKey[]; removeIds: string[] } {
  const want = new Map<string, LinkKey>()
  for (const w of wanted) want.set(keyOf(w), { disciplineId: w.disciplineId, groupId: w.groupId ?? null })
  const kept = new Set<string>()
  const removeIds: string[] = []
  for (const c of current) {
    const k = keyOf(c)
    if (want.has(k) && !kept.has(k)) kept.add(k)
    else removeIds.push(c.id)
  }
  const add = [...want.entries()].filter(([k]) => !kept.has(k)).map(([, v]) => v)
  return { add, removeIds }
}
