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

/** Concatena os tokens de r[start..end) — com e sem partículas ("MARIADACONCEICAO" e "MARIACONCEICAO"). */
function runVariants(tokens: readonly string[], start: number, end: number): string[] {
  const run = tokens.slice(start, end)
  const full = run.join('')
  const noParticles = run.filter((t) => !PARTICLES.has(t)).join('')
  return full === noParticles ? [full] : [full, noParticles]
}

/**
 * Tenta casar os tokens do nome informado (g) com trechos contíguos e não sobrepostos do cadastro (r).
 * Um trecho de g (um ou mais tokens juntos) casa com um trecho de r quando as letras, sem espaços, são iguais —
 * assim "Mariaeduarda" casa com "MARIA EDUARDA" e vice-versa. O primeiro trecho tem de começar no primeiro nome.
 * Tokens do cadastro que não forem usados são sobrenomes omitidos (aceitos).
 */
function alignTokens(g: readonly string[], r: readonly string[], gi: number, used: readonly boolean[]): boolean {
  if (gi === g.length) {
    return true
  }
  for (let ge = gi + 1; ge <= g.length; ge++) {
    const piece = g.slice(gi, ge).join('')
    const starts = gi === 0 ? [0] : r.map((_, i) => i)
    for (const rs of starts) {
      if (used[rs] || PARTICLES.has(r[rs] ?? '')) {
        continue
      }
      for (let re = rs + 1; re <= r.length && !used[re - 1]; re++) {
        if (PARTICLES.has(r[re - 1] ?? '')) {
          continue
        }
        if (runVariants(r, rs, re).includes(piece)) {
          const next = used.map((u, i) => u || (i >= rs && i < re))
          if (alignTokens(g, r, ge, next)) {
            return true
          }
        }
      }
    }
  }
  return false
}

/**
 * O nome do Google costuma ser abreviado ("Willen Carneiro") e o tirado do e-mail junta nomes compostos
 * ("Mariaeduarda Medeiros"). Aceitamos quando: pelo menos dois nomes, mesmo primeiro nome, e todos os nomes
 * aparecem no nome do relatório — ignorando acentos, partículas e espaços entre nomes compostos.
 * Sobrenomes do meio podem faltar. Ambiguidade entre alunos é tratada em findUniqueStudentMatch.
 */
export function namesCompatible(googleName: string, rosterName: string): boolean {
  const g = significantTokens(googleName)
  const r = normalizeName(rosterName).split(' ').filter((t) => t.length > 0)
  if (g.length < 2 || r.length === 0) {
    return false
  }
  return alignTokens(g, r, 0, r.map(() => false))
}

const compact = (name: string): string => significantTokens(name).join('')

export function findUniqueStudentMatch<T extends { nome: string }>(googleName: string, students: readonly T[]): T | null {
  const target = compact(googleName)
  const exact = target ? students.filter((s) => compact(s.nome) === target) : []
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
