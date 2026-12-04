/** "MARIA DA SILVA" → "Maria da Silva" (o relatório vem todo em maiúsculas). */
export function titleCase(name: string): string {
  return name
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase())
    .replace(/\s(D[aeo]s?|E)(?=\s)/g, (m) => m.toLowerCase())
}

export const firstAndLast = (name: string) => {
  const parts = titleCase(name).split(' ')
  return parts.length > 1 ? `${parts[0]} ${parts.at(-1)}` : (parts[0] ?? name)
}
