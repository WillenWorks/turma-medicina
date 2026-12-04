import { describe, expect, it } from 'vitest'
import { findUniqueStudentMatch, namesCompatible, normalizeName } from '../src/lib/names'

const roster = [
  { id: '1', nome: 'WILLEN LEOLATTO CARNEIRO' },
  { id: '2', nome: 'MARIA EDUARDA BUSATO MEDEIROS' },
  { id: '3', nome: 'MARIA LUIZA PASSOS MEDEIROS' },
  { id: '4', nome: 'NATÁLIA OLIVEIRA GONÇALVES BROERING' },
  { id: '5', nome: 'CAMILA SEEBER' },
  { id: '6', nome: 'FERNANDA SEEBER' },
]

describe('normalizeName', () => {
  it('remove acentos, pontuação e espaços extras', () => {
    expect(normalizeName('  Natália  Oliveira-Gonçalves ')).toBe('NATALIA OLIVEIRA GONCALVES')
  })
})

describe('namesCompatible', () => {
  it('aceita primeiro + último nome', () => {
    expect(namesCompatible('Willen Carneiro', 'WILLEN LEOLATTO CARNEIRO')).toBe(true)
  })
  it('aceita nome completo com acento diferente', () => {
    expect(namesCompatible('Natalia Oliveira Goncalves Broering', 'NATÁLIA OLIVEIRA GONÇALVES BROERING')).toBe(true)
  })
  it('ignora partículas (de, da, dos)', () => {
    expect(namesCompatible('Marcos de Souza', 'MARCOS ANTONIO DE SOUZA')).toBe(true)
  })
  it('rejeita primeiro nome diferente', () => {
    expect(namesCompatible('Fernanda Seeber', 'CAMILA SEEBER')).toBe(false)
  })
  it('rejeita sobrenome que não existe no relatório', () => {
    expect(namesCompatible('Willen Silva', 'WILLEN LEOLATTO CARNEIRO')).toBe(false)
  })
  it('rejeita só o primeiro nome', () => {
    expect(namesCompatible('Willen', 'WILLEN LEOLATTO CARNEIRO')).toBe(false)
  })
})

describe('findUniqueStudentMatch', () => {
  it('encontra pelo nome completo', () => {
    expect(findUniqueStudentMatch('Willen Leolatto Carneiro', roster)?.id).toBe('1')
  })
  it('encontra por primeiro + último quando é único', () => {
    expect(findUniqueStudentMatch('Willen Carneiro', roster)?.id).toBe('1')
  })
  it('não decide quando há ambiguidade', () => {
    expect(findUniqueStudentMatch('Maria Medeiros', roster)).toBeNull()
  })
  it('desempata com nome do meio', () => {
    expect(findUniqueStudentMatch('Maria Luiza Medeiros', roster)?.id).toBe('3')
  })
  it('retorna null quando não há candidato', () => {
    expect(findUniqueStudentMatch('Fulano de Tal', roster)).toBeNull()
  })
})
