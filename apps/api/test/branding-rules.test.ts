import { describe, expect, it } from 'vitest'
import { initials, logoVersion, MAX_LOGO_BYTES, parseLogo, validColor } from '../src/lib/branding-rules'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
const url = (mime: string, b: Buffer) => `data:${mime};base64,${b.toString('base64')}`

describe('marca da turma', () => {
  it('cor #rrggbb', () => {
    expect(validColor('#1a2B3c')).toBe(true)
    expect(validColor('azul')).toBe(false)
    expect(validColor('#123')).toBe(false)
  })
  it('aceita PNG, JPEG e WebP de verdade', () => {
    expect(parseLogo(url('image/png', PNG))).toMatchObject({ mime: 'image/png' })
    expect(parseLogo(url('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])))).toMatchObject({ mime: 'image/jpeg' })
    expect(parseLogo(url('image/webp', Buffer.from('RIFF0000WEBPVP8 ')))).toMatchObject({ mime: 'image/webp' })
  })
  it('recusa SVG, tipo trocado e arquivo grande', () => {
    expect(parseLogo(url('image/svg+xml', Buffer.from('<svg/>')))).toBe('formato')
    expect(parseLogo(url('image/png', Buffer.from('<svg onload=alert(1)>')))).toBe('formato')
    expect(parseLogo(url('image/png', Buffer.concat([PNG, Buffer.alloc(MAX_LOGO_BYTES)])))).toBe('tamanho')
  })
  it('versão muda com o logo', () => {
    expect(logoVersion('a')).not.toBe(logoVersion('b'))
    expect(logoVersion('a')).toHaveLength(12)
  })
  it('iniciais do nome', () => {
    expect(initials('Medicina Uniplac 2027')).toBe('MU')
    expect(initials('Turma 21')).toBe('21')
    expect(initials('Ética e Saúde')).toBe('ES')
  })
})
