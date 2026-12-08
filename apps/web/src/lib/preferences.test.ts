import { describe, expect, it } from 'vitest'
import { applyAppearance, APPEARANCE_KEY, isDark } from './preferences'

describe('isDark', () => {
  it('claro/escuro mandam; automático segue o sistema', () => {
    expect(isDark('escuro', false)).toBe(true)
    expect(isDark('claro', true)).toBe(false)
    expect(isDark('auto', true)).toBe(true)
    expect(isDark('auto', false)).toBe(false)
  })
})

describe('applyAppearance', () => {
  it('liga a classe dark, ajusta o texto e guarda para o próximo carregamento', () => {
    window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    applyAppearance('escuro', 'grande')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.fontSize).toBe('112.5%')
    expect(JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? '{}')).toEqual({ theme: 'escuro', textSize: 'grande' })
    applyAppearance('claro', 'normal')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
  })
})
