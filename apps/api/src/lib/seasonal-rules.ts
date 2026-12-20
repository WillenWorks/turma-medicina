import { SEASONAL_MODAL_DAYS, SEASONAL_THEMES, type SeasonalTheme } from '@turma/shared'

const DAY_MS = 86_400_000

/** Valor guardado em site_settings → tema; qualquer coisa estranha vira "desligado". */
export function parseSeasonalTheme(value: unknown): SeasonalTheme {
  return typeof value === 'string' && (SEASONAL_THEMES as readonly string[]).includes(value) ? (value as SeasonalTheme) : 'off'
}

/** Mensagem que já saiu vira aviso publicado: não se edita nem se apaga mais (como os avisos). */
export function isEditable(msg: { publishedAt: Date | null }): boolean {
  return msg.publishedAt === null
}

/** Ao programar, o horário precisa estar no futuro (uma margem de 1 min evita "já passou" por relógio). */
export function isSchedulable(publishAt: Date, now: Date): boolean {
  return publishAt.getTime() > now.getTime() - 60_000
}

/** Hora de sair: não apagada, ainda não publicada e com o horário alcançado. */
export function isDue(msg: { publishAt: Date; publishedAt: Date | null; deletedAt?: Date | null }, now: Date): boolean {
  return !msg.deletedAt && msg.publishedAt === null && msg.publishAt.getTime() <= now.getTime()
}

/** A janela (modal) aparece para quem ainda não viu durante alguns dias depois de a mensagem sair. */
export function modalStillOpen(msg: { showModal: boolean; publishedAt: Date | null }, now: Date, days = SEASONAL_MODAL_DAYS): boolean {
  if (!msg.showModal || msg.publishedAt === null) return false
  const age = now.getTime() - msg.publishedAt.getTime()
  return age >= 0 && age < days * DAY_MS
}
