/** Preferências de cada pessoa (spec 0008). No banco fica só o que ela mudou; o resto vem daqui. */

export const THEMES = ['claro', 'escuro', 'auto'] as const
export type Theme = (typeof THEMES)[number]
export const THEME_LABELS: Record<Theme, string> = { claro: 'Claro', escuro: 'Escuro', auto: 'Automático' }

export const TEXT_SIZES = ['normal', 'grande', 'extra'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const TEXT_SIZE_LABELS: Record<TextSize, string> = { normal: 'Normal', grande: 'Grande', extra: 'Extra grande' }
/** Tamanho da fonte base (o Tailwind usa rem, então tudo escala junto). */
export const TEXT_SIZE_PERCENT: Record<TextSize, number> = { normal: 100, grande: 112.5, extra: 125 }

export const AGENDA_VIEWS = ['lista', 'dia', 'semana', 'mes'] as const
export type AgendaView = (typeof AGENDA_VIEWS)[number]
export const AGENDA_VIEW_LABELS: Record<AgendaView, string> = { lista: 'Lista', dia: 'Dia', semana: 'Semana', mes: 'Mês' }

export interface Preferences {
  theme: Theme
  textSize: TextSize
  agendaView: AgendaView
}

export const DEFAULT_PREFERENCES: Preferences = { theme: 'auto', textSize: 'normal', agendaView: 'semana' }

const pick = <T extends string>(allowed: readonly T[], value: unknown, fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback

/** Lê o JSON guardado com defesa: valor inválido ou ausente vira o padrão. */
export function resolvePreferences(stored: unknown): Preferences {
  const s = stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {}
  return {
    theme: pick(THEMES, s.theme, DEFAULT_PREFERENCES.theme),
    textSize: pick(TEXT_SIZES, s.textSize, DEFAULT_PREFERENCES.textSize),
    agendaView: pick(AGENDA_VIEWS, s.agendaView, DEFAULT_PREFERENCES.agendaView),
  }
}

/** Junta a mudança ao que está guardado, sem apagar chaves que já existiam. */
export function mergePreferences(stored: Record<string, unknown>, patch: Partial<Preferences>): Record<string, unknown> {
  const out = { ...stored }
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) out[key] = value
  }
  return out
}
