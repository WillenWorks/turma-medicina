const HOUR_MS = 3_600_000
const ONE_DAY_MS = 24 * HOUR_MS
const THREE_DAYS_MS = 72 * HOUR_MS

export type ReminderRef = 'event' | 'task'
export type ReminderWindow = '1d' | '3d'

/**
 * Quais lembretes já estão "na janela". Provas/trabalhos: 3 dias e 1 dia antes; tarefas: 1 dia antes.
 * Rodar várias vezes é seguro: a chave única impede duplicar.
 */
export function dueReminders(
  now: Date,
  items: { ref: ReminderRef; id: string; at: Date }[],
): { ref: ReminderRef; id: string; window: ReminderWindow }[] {
  const out: { ref: ReminderRef; id: string; window: ReminderWindow }[] = []
  for (const item of items) {
    const left = item.at.getTime() - now.getTime()
    if (left <= 0) continue
    if (left <= ONE_DAY_MS) {
      out.push({ ref: item.ref, id: item.id, window: '1d' })
    } else if (item.ref === 'event' && left <= THREE_DAYS_MS) {
      out.push({ ref: item.ref, id: item.id, window: '3d' })
    }
  }
  return out
}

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
