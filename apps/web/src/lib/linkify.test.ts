import { describe, expect, it } from 'vitest'
import { linkify } from './linkify'

describe('linkify', () => {
  it('separa texto e links http(s), sem levar a pontuação final', () => {
    expect(linkify('Veja https://drive.google.com/x?a=1. Valeu')).toEqual([
      { text: 'Veja ' },
      { text: 'https://drive.google.com/x?a=1', href: 'https://drive.google.com/x?a=1' },
      { text: '. Valeu' },
    ])
  })

  it('ignora esquemas perigosos e texto sem link', () => {
    expect(linkify('javascript:alert(1)')).toEqual([{ text: 'javascript:alert(1)' }])
    expect(linkify('')).toEqual([])
  })

  it('www. vira https://', () => {
    expect(linkify('www.unifacvest.edu.br')).toEqual([{ text: 'www.unifacvest.edu.br', href: 'https://www.unifacvest.edu.br' }])
  })
})
