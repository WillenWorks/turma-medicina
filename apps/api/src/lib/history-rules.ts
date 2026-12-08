/** Desfazer e histórico de alterações (spec 0011). */

export const RESTORE_WINDOW_MS = 10 * 60_000

export type RestoreCheck = 'ok' | 'not_deleted' | 'expired'

export function restoreCheck(deletedAt: Date | null, now: Date): RestoreCheck {
  if (!deletedAt) return 'not_deleted'
  return now.getTime() - deletedAt.getTime() <= RESTORE_WINDOW_MS ? 'ok' : 'expired'
}

/** Arquivos de materiais apagados antes deste instante já não podem voltar: podem sair do Storage. */
export const purgeCutoff = (now: Date) => new Date(now.getTime() - RESTORE_WINDOW_MS)

export interface HistoryChange {
  field: string
  before: string | null
  after: string | null
}

/** Valores já formatados para leitura ("qui 10/12 08:00", "Anatomia"), por rótulo de campo. */
export type Readable = Record<string, string | null>

export function readableDiff(before: Readable, after: Readable): HistoryChange[] {
  const fields = [...new Set([...Object.keys(before), ...Object.keys(after)])]
  return fields
    .map((field) => ({ field, before: before[field] || null, after: after[field] || null }))
    .filter((c) => c.before !== c.after)
}

const SHORT_TEXT_MAX = 80

export function shortText(text: string | null | undefined, max = SHORT_TEXT_MAX): string | null {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!clean) return null
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}
