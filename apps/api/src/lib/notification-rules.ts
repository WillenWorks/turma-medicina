export type ReminderRef = 'event' | 'task'
/** Janelas: 3 dias antes, 1 dia antes, manhã do dia (regras em channel-rules.ts). */
export type ReminderWindow = '3d' | '1d' | 'manha'

export const reminderKeyPrefix = (ref: ReminderRef, id: string) => `reminder:${ref}:${id}:`

export const reminderKey = (ref: ReminderRef, id: string, window: ReminderWindow) => `${reminderKeyPrefix(ref, id)}${window}`

/** A liderança responde pela turma toda: recebe os avisos de qualquer turma/subturma. Quem fez a ação fica de fora. */
export function withLeadership<T extends { id: string }>(audience: T[], leadership: T[], excludeUserId: string | null): T[] {
  const byId = new Map<string, T>()
  for (const r of [...audience, ...leadership]) {
    if (r.id !== excludeUserId) byId.set(r.id, r)
  }
  return [...byId.values()]
}
