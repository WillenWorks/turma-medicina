/** O que a aula exige do aluno (spec 0033). */
export const WEAR_ITEMS = ['roupa_branca', 'touca', 'mascara'] as const
export type WearItem = (typeof WEAR_ITEMS)[number]

export const WEAR_ITEM_LABELS: Record<WearItem, string> = {
  roupa_branca: 'Roupa branca',
  touca: 'Touca',
  mascara: 'Máscara',
}

/** Sem repetição e sempre na mesma ordem. */
export const normalizeWearItems = (items: readonly WearItem[]): WearItem[] => WEAR_ITEMS.filter((i) => items.includes(i))

/** null (não informado) é diferente de [] (não precisa de nada). */
export function sameWearItems(a: readonly WearItem[] | null, b: readonly WearItem[] | null): boolean {
  if (!a || !b) return a === b
  return normalizeWearItems(a).join() === normalizeWearItems(b).join()
}

/** O que gravar no dia: igual à grade → null, para o dia continuar acompanhando a grade. */
export function wearItemsOverride(chosen: readonly WearItem[], slotItems: readonly WearItem[] | null): WearItem[] | null {
  return sameWearItems(chosen, slotItems) ? null : normalizeWearItems(chosen)
}

/** "Roupa branca, touca e máscara"; null quando não há nada para mostrar. */
export function wearItemsText(items: readonly WearItem[] | null | undefined): string | null {
  const labels = normalizeWearItems(items ?? []).map((i, n) => (n === 0 ? WEAR_ITEM_LABELS[i] : WEAR_ITEM_LABELS[i].toLowerCase()))
  if (labels.length === 0) return null
  const last = labels.pop() as string
  return labels.length ? `${labels.join(', ')} e ${last}` : last
}
