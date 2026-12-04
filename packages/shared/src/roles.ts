export const ROLES = ['admin', 'lider', 'vice_lider', 'aluno'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Admin / TI',
  lider: 'Líder da turma',
  vice_lider: 'Vice-líder',
  aluno: 'Aluno(a)',
}

const PUBLISHERS: ReadonlySet<Role> = new Set(['admin', 'lider', 'vice_lider'])

export function canPublish(role: Role): boolean {
  return PUBLISHERS.has(role)
}

export function canModerate(role: Role): boolean {
  return PUBLISHERS.has(role)
}

export function isAdmin(role: Role): boolean {
  return role === 'admin'
}
