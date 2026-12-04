const SESSION_TARGET = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}):(\d{4}-\d{2}-\d{2})$/i

/** Comentários de aula usam o alvo "slotId:AAAA-MM-DD" (a ocorrência pode ainda não existir no banco). */
export function parseSessionTarget(targetId: string): { slotId: string; date: string } | null {
  const m = targetId.match(SESSION_TARGET)
  return m?.[1] && m[2] ? { slotId: m[1].toLowerCase(), date: m[2] } : null
}

export function canEditComment(input: { authorId: string; userId: string }): boolean {
  return input.authorId === input.userId
}

export function canDeleteComment(input: { authorId: string; userId: string; isModerator: boolean }): boolean {
  return input.isModerator || input.authorId === input.userId
}
