import { describe, expect, it } from 'vitest'
import { firstAndLast, titleCase } from './format'

describe('format', () => {
  it('capitaliza nomes do relatório mantendo partículas minúsculas', () => {
    expect(titleCase('MARCOS ANTONIO DE SOUZA')).toBe('Marcos Antonio de Souza')
    expect(titleCase('NATÁLIA OLIVEIRA GONÇALVES')).toBe('Natália Oliveira Gonçalves')
  })
  it('abrevia para primeiro e último nome', () => {
    expect(firstAndLast('WILLEN LEOLATTO CARNEIRO')).toBe('Willen Carneiro')
  })
})
