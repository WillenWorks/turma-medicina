/**
 * Pedido de turma nova (spec 0023): regras puras do cadastro self-service da plataforma.
 */
import { validateSlug } from './tenant-rules'

export interface CohortRequestInput {
  name: string
  email: string
  institution: string
  course: string
  cohortName: string
  slug: string
  termLabel: string
  termStartsOn: string
  groups: string[]
}

export type CohortRequestProblem =
  | 'nome'
  | 'email'
  | 'email_pessoal'
  | 'instituicao'
  | 'curso'
  | 'nome_turma'
  | 'slug_formato'
  | 'slug_reservado'
  | 'periodo'
  | 'inicio'
  | 'subturmas'

/** No piloto a turma precisa de e-mail institucional: é ele que decide quem entra (spec 0022). */
export const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'hotmail.com', 'hotmail.com.br', 'outlook.com', 'outlook.com.br', 'live.com',
  'msn.com', 'yahoo.com', 'yahoo.com.br', 'icloud.com', 'me.com', 'bol.com.br', 'uol.com.br', 'terra.com.br',
  'proton.me', 'protonmail.com',
])

const EMAIL_RE = /^[^\s@]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i
const TERM_RE = /^\d{4}\/[12]$/
const GROUP_RE = /^[A-Z0-9]{1,4}$/
export const MAX_GROUPS = 12

export function emailDomainOf(email: string): string {
  return email.trim().toLowerCase().split('@')[1] ?? ''
}

export function isPersonalEmailDomain(domain: string): boolean {
  return PERSONAL_EMAIL_DOMAINS.has(domain.toLowerCase())
}

function isValidDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return false
  }
  const d = new Date(`${iso}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso
}

export function validateCohortRequest(input: CohortRequestInput): CohortRequestProblem[] {
  const problems: CohortRequestProblem[] = []
  if (!input.name.trim()) problems.push('nome')
  const email = input.email.trim()
  if (!EMAIL_RE.test(email)) {
    problems.push('email')
  } else if (isPersonalEmailDomain(emailDomainOf(email))) {
    problems.push('email_pessoal')
  }
  if (!input.institution.trim()) problems.push('instituicao')
  if (!input.course.trim()) problems.push('curso')
  if (!input.cohortName.trim()) problems.push('nome_turma')
  const slugProblem = validateSlug(input.slug)
  if (slugProblem === 'formato') problems.push('slug_formato')
  if (slugProblem === 'reservado') problems.push('slug_reservado')
  if (!TERM_RE.test(input.termLabel)) problems.push('periodo')
  if (!isValidDate(input.termStartsOn)) problems.push('inicio')
  const groups = input.groups
  if (groups.length === 0 || groups.length > MAX_GROUPS || new Set(groups).size !== groups.length || !groups.every((g) => GROUP_RE.test(g))) {
    problems.push('subturmas')
  }
  return problems
}

/** Primeiro slug livre: o pedido, depois "-2", "-3"... (pula reservados e ocupados). */
export function suggestFreeSlug(slug: string, taken: ReadonlySet<string>): string {
  const free = (s: string) => validateSlug(s) === null && !taken.has(s)
  if (free(slug)) {
    return slug
  }
  const base = slug.slice(0, 36).replace(/-+$/g, '')
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`
    if (free(candidate)) {
      return candidate
    }
  }
  throw new Error('nenhum slug livre')
}

export interface GroupNode {
  code: string
  parent: string | null
  kind: 'turma' | 'subturma'
  sortOrder: number
}

/** Subturma é filha da turma cujo código é o seu prefixo (A1 → A), quando essa turma foi informada. */
export function groupTree(codes: string[]): GroupNode[] {
  const set = new Set(codes)
  return codes.map((code, i) => {
    const parent = [...set].filter((p) => p !== code && code.startsWith(p)).sort((a, b) => b.length - a.length)[0] ?? null
    return { code, parent, kind: parent ? 'subturma' : 'turma', sortOrder: i }
  })
}
