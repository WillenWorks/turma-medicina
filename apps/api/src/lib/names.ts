// Partículas não identificam ninguém e variam entre o cadastro e o perfil Google.
const PARTICLES = new Set(['DA', 'DE', 'DO', 'DAS', 'DOS', 'E'])

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function significantTokens(name: string): string[] {
  return normalizeName(name)
    .split(' ')
    .filter((t) => t.length > 0 && !PARTICLES.has(t))
}

/**
 * O nome do Google costuma ser abreviado ("Willen Carneiro"). Aceitamos quando:
 * mesmo primeiro nome, pelo menos dois nomes, e todos aparecem no nome do relatório.
 */
export function namesCompatible(googleName: string, rosterName: string): boolean {
  const g = significantTokens(googleName)
  const r = significantTokens(rosterName)
  if (g.length < 2 || r.length === 0) {
    return false
  }
  if (g[0] !== r[0]) {
    return false
  }
  const rest = new Set(r.slice(1))
  return g.slice(1).every((t) => rest.has(t))
}

export function findUniqueStudentMatch<T extends { nome: string }>(googleName: string, students: readonly T[]): T | null {
  const target = normalizeName(googleName)
  const exact = students.filter((s) => normalizeName(s.nome) === target)
  if (exact.length === 1) {
    return exact[0] ?? null
  }
  const compatible = students.filter((s) => namesCompatible(googleName, s.nome))
  return compatible.length === 1 ? (compatible[0] ?? null) : null
}

const EMAIL_SUFFIXES = new Set(['aluno', 'aluna', 'acad', 'academico'])

/** "willen.leolatto.aluno@unifacvest.edu.br" → "Willen Leolatto" (padrão dos e-mails institucionais). */
export function nameFromInstitutionalEmail(email: string): string {
  const local = email.split('@')[0] ?? ''
  return local
    .split(/[._-]+/)
    .map((part) => part.replace(/[0-9]/g, ''))
    .filter((part) => part.length > 0 && !EMAIL_SUFFIXES.has(part.toLowerCase()))
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}
