import { canPublish, type Role } from '@turma/shared'

export type ScopeChoice = 'mine' | 'all'

/**
 * A liderança (admin, líder, vice) responde pela turma inteira: pode ver tudo de todas as turmas.
 * Aluno sempre fica restrito à própria turma/subturma. null = sem filtro.
 */
export function effectiveScope(role: Role, requested: ScopeChoice, ownScope: string[] | null): string[] | null {
  return canPublish(role) && requested === 'all' ? null : ownScope
}

export function canSeeGroup(role: Role, ownScope: string[] | null, groupId: string | null): boolean {
  return canPublish(role) || ownScope === null || groupId === null || ownScope.includes(groupId)
}
