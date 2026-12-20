import { describe, expect, it } from 'vitest'
import { isDue, isEditable, isSchedulable, modalStillOpen, parseSeasonalTheme } from '../src/lib/seasonal-rules'

const now = new Date('2026-12-24T15:00:00Z') // 24/12 12:00 em Brasília

describe('tema sazonal', () => {
  it('aceita só os temas conhecidos', () => {
    expect(parseSeasonalTheme('natal')).toBe('natal')
    expect(parseSeasonalTheme('off')).toBe('off')
    expect(parseSeasonalTheme('pascoa')).toBe('off')
    expect(parseSeasonalTheme(null)).toBe('off')
    expect(parseSeasonalTheme({ natal: true })).toBe('off')
  })
})

describe('mensagens programadas', () => {
  it('sai quando o horário chega, uma vez só, e nunca se apagada', () => {
    const msg = { publishAt: now, publishedAt: null as Date | null, deletedAt: null as Date | null }
    expect(isDue(msg, new Date(now.getTime() - 1000))).toBe(false)
    expect(isDue(msg, now)).toBe(true)
    expect(isDue({ ...msg, publishedAt: now }, now)).toBe(false)
    expect(isDue({ ...msg, deletedAt: now }, now)).toBe(false)
  })

  it('só programa para o futuro (com 1 min de folga) e só edita antes de sair', () => {
    expect(isSchedulable(new Date(now.getTime() + 3_600_000), now)).toBe(true)
    expect(isSchedulable(new Date(now.getTime() - 30_000), now)).toBe(true)
    expect(isSchedulable(new Date(now.getTime() - 120_000), now)).toBe(false)
    expect(isEditable({ publishedAt: null })).toBe(true)
    expect(isEditable({ publishedAt: now })).toBe(false)
  })

  it('a janela abre só depois de sair, por 7 dias, e só se marcada', () => {
    const published = { showModal: true, publishedAt: now }
    expect(modalStillOpen({ showModal: true, publishedAt: null }, now)).toBe(false)
    expect(modalStillOpen(published, now)).toBe(true)
    expect(modalStillOpen(published, new Date(now.getTime() + 6.9 * 86_400_000))).toBe(true)
    expect(modalStillOpen(published, new Date(now.getTime() + 7 * 86_400_000))).toBe(false)
    expect(modalStillOpen({ ...published, showModal: false }, now)).toBe(false)
  })
})
