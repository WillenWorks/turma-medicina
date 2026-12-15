import { useEffect } from 'react'
import { useAuthOptions } from './cohort'

/** Marca da turma (spec 0026): a cor escolhida pela turma vira a paleta do site (cabeçalho, botões, destaques). */

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1]!, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function rgbToHex([r, g, b]: Rgb): string {
  return '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
}

function mix(a: Rgb, b: Rgb, amount: number): Rgb {
  return [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount, a[2] + (b[2] - a[2]) * amount]
}

/** Luminância relativa (WCAG). */
export function luminance(hex: string): number {
  const rgb = hexToRgb(hex)
  if (!rgb) return 0
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (l1 + 0.05) / (l2 + 0.05)
}

const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [255, 255, 255]
const DARK_PAGE: Rgb = [11, 21, 18]

export interface BrandPalette {
  e950: string
  e900: string
  e800: string
  e700: string
  e600: string
  t500: string
  t100: string
  darkBrand: string
  darkT100: string
}

/**
 * Monta a paleta a partir da cor da turma. Cor clara demais é escurecida até o texto branco dos botões
 * (sobre o tom 600, o mais claro com texto branco) ter contraste de pelo menos 4,5:1.
 */
export function brandPalette(color: string): BrandPalette | null {
  let base = hexToRgb(color)
  if (!base) return null
  for (let i = 0; i < 40 && contrast(rgbToHex(mix(base, WHITE, 0.22)), '#ffffff') < 4.5; i++) base = mix(base, BLACK, 0.08)
  let darkBrand = mix(base, WHITE, 0.55)
  for (let i = 0; i < 20 && contrast(rgbToHex(darkBrand), '#13211d') < 4.5; i++) darkBrand = mix(darkBrand, WHITE, 0.15)
  return {
    e950: rgbToHex(mix(base, BLACK, 0.45)),
    e900: rgbToHex(mix(base, BLACK, 0.2)),
    e800: rgbToHex(base),
    e700: rgbToHex(mix(base, WHITE, 0.1)),
    e600: rgbToHex(mix(base, WHITE, 0.22)),
    t500: rgbToHex(mix(base, WHITE, 0.35)),
    t100: rgbToHex(mix(base, WHITE, 0.85)),
    darkBrand: rgbToHex(darkBrand),
    darkT100: rgbToHex(mix(base, DARK_PAGE, 0.6)),
  }
}

export function brandCss(p: BrandPalette): string {
  return [
    `html:root{--color-emerald-950:${p.e950};--color-emerald-900:${p.e900};--color-emerald-800:${p.e800};`,
    `--color-emerald-700:${p.e700};--color-emerald-600:${p.e600};--color-teal-500:${p.t500}}`,
    `html:not(.dark){--color-brand:${p.e800};--color-brand-strong:${p.e900};--color-teal-100:${p.t100}}`,
    `html.dark{--color-brand:${p.darkBrand};--color-teal-100:${p.darkT100}}`,
  ].join('')
}

const STYLE_ID = 'cohort-brand'

/** Aplica a cor da turma; sem cor própria, vale a paleta padrão do styles.css. */
export function useBrandTheme() {
  const { cohort } = useAuthOptions()
  const color = cohort.color
  useEffect(() => {
    const palette = color ? brandPalette(color) : null
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null
    const meta = document.querySelector('meta[name="theme-color"]')
    if (!palette) {
      style?.remove()
      meta?.setAttribute('content', '#0B3B30')
      return
    }
    if (!style) {
      style = document.createElement('style')
      style.id = STYLE_ID
      document.head.appendChild(style)
    }
    style.textContent = brandCss(palette)
    meta?.setAttribute('content', palette.e900)
  }, [color])
}
