/**
 * Datas especiais (spec 0032): tema sazonal do site e mensagens programadas (Natal, Ano Novo...).
 * Configurado pelo admin em Admin → Datas especiais.
 */
export const SEASONAL_THEMES = ['off', 'natal'] as const
export type SeasonalTheme = (typeof SEASONAL_THEMES)[number]
export const SEASONAL_THEME_LABELS: Record<SeasonalTheme, string> = { off: 'Desligado', natal: 'Natal (neve)' }

/** Por quantos dias, depois de sair, a mensagem ainda abre como janela para quem não viu. */
export const SEASONAL_MODAL_DAYS = 7
export const SEASONAL_TITLE_MAX = 150
export const SEASONAL_BODY_MAX = 3000

export interface SiteSettingsResponse {
  seasonalTheme: SeasonalTheme
}

export interface SeasonalMessageResponse {
  id: string
  title: string
  body: string
  publishAt: string
  showModal: boolean
  sendEmail: boolean
  publishedAt: string | null
}
