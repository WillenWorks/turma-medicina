import { describe, expect, it } from 'vitest'
import { buildManifest } from '../src/lib/manifest-rules'

describe('buildManifest', () => {
  it('turma padrão mantém nome e brasão originais', () => {
    const m = buildManifest({ isDefault: true, displayName: 'x', color: '#123456' })
    expect(m.name).toBe('Medicina 2026–2032')
    expect(m.icons[0]!.src).toBe('/icon-192.png')
    expect(m.theme_color).toBe('#0B3B30')
  })
  it('outra turma: nome, cor e ícone MemoryMed', () => {
    const m = buildManifest({ isDefault: false, displayName: 'Turma 21', color: '#1e3a8a' })
    expect(m).toMatchObject({ name: 'Turma 21', short_name: 'Turma 21', theme_color: '#1e3a8a' })
    expect(m.icons.every((i) => i.src.startsWith('/memorymed-'))).toBe(true)
  })
  it('nome longo vira MemoryMed no atalho', () => {
    expect(buildManifest({ isDefault: false, displayName: 'Medicina Uniplac 2027', color: null }).short_name).toBe('MemoryMed')
  })
})
