import type { Role } from '@turma/shared'

/** Mensagem de bloqueio, ou null se a troca de papel é permitida. */
export function checkRoleChange(input: { actorId: string; targetId: string; currentRole: Role; newRole: Role; adminCount: number }): string | null {
  if (input.actorId === input.targetId) {
    return 'Você não pode mudar o seu próprio papel (peça a outro admin).'
  }
  if (input.currentRole === 'admin' && input.newRole !== 'admin' && input.adminCount <= 1) {
    return 'Este é o último admin: promova outra pessoa antes de rebaixá-lo.'
  }
  return null
}
