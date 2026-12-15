import { describe, expect, it } from 'vitest'
import { brandCss, brandPalette, contrast } from './brand'

describe('brandPalette', () => {
  it('cor inválida não gera paleta', () => {
    expect(brandPalette('vermelho')).toBeNull()
    expect(brandPalette('#abc')).toBeNull()
  })

  it('cor escura é usada como está no tom principal', () => {
    expect(brandPalette('#1e3a8a')!.e800).toBe('#1e3a8a')
  })

  it('cor clara é escurecida até o texto branco ficar legível', () => {
    const p = brandPalette('#ffe680')!
    expect(contrast(p.e600, '#ffffff')).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p.e700, '#ffffff')).toBeGreaterThanOrEqual(4.5)
  })

  it('no modo escuro o destaque fica claro o bastante sobre o fundo', () => {
    const p = brandPalette('#7f1d1d')!
    expect(contrast(p.darkBrand, '#13211d')).toBeGreaterThanOrEqual(4.5)
  })

  it('CSS sobrescreve os tokens do tema', () => {
    const css = brandCss(brandPalette('#1e3a8a')!)
    expect(css).toContain('--color-emerald-800:#1e3a8a')
    expect(css).toContain('html.dark{--color-brand:')
  })
})
