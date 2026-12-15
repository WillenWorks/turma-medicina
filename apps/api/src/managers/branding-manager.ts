import { parseLogo, validColor } from '../lib/branding-rules'
import { AppError } from '../lib/errors'
import { parseSettings } from '../lib/cohort-policy'
import type { CohortRow, DefaultCohortRepository } from '../repositories/cohort-repository'

export interface BrandingInput {
  displayName?: string
  tagline?: string
  /** null = volta ao verde padrão. */
  color?: string | null
  /** data:image/...;base64 — null = tira o logo; ausente = mantém. */
  logo?: string | null
}

/** Marca da turma (spec 0026): nome exibido, frase, cor e logo. Só o admin da própria turma muda. */
export class BrandingManager {
  constructor(private readonly cohorts: Pick<DefaultCohortRepository, 'patchSettings'>) {}

  async update(cohort: CohortRow, input: BrandingInput): Promise<{ ok: true }> {
    const patch: Record<string, unknown> = {}
    if (input.displayName !== undefined) {
      const v = input.displayName.trim()
      if (v.length < 2 || v.length > 60) throw new AppError('VALIDATION', 'Nome da turma com 2 a 60 caracteres.')
      patch.display_name = v
    }
    if (input.tagline !== undefined) {
      const v = input.tagline.trim()
      if (v.length > 120) throw new AppError('VALIDATION', 'Frase com até 120 caracteres.')
      patch.tagline = v || null
    }
    if (input.color !== undefined) {
      if (input.color !== null && !validColor(input.color)) throw new AppError('VALIDATION', 'Cor no formato #rrggbb.')
      patch.brand_color = input.color
    }
    if (input.logo !== undefined) {
      if (input.logo !== null) {
        const logo = parseLogo(input.logo)
        if (logo === 'formato') throw new AppError('VALIDATION', 'Use uma imagem PNG, JPG ou WebP.')
        if (logo === 'tamanho') throw new AppError('VALIDATION', 'Imagem grande demais (máximo 200 KB).')
      }
      patch.logo = input.logo
    }
    if (Object.keys(patch).length) await this.cohorts.patchSettings(cohort.id, patch)
    return { ok: true }
  }

  /** Logo da turma para servir como imagem (null = sem logo). */
  logoOf(cohort: CohortRow): ReturnType<typeof parseLogo> | null {
    const s = parseSettings(cohort.settings)
    return s.logo ? parseLogo(s.logo) : null
  }
}
