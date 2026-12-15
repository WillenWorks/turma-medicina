import { describe, expect, it } from 'vitest'
import { detectSeparator, nextColor, normalizeDiscipline, parseRoster, validateDiscipline, validateRoster, DISCIPLINE_PALETTE } from '../src/lib/roster-rules'

describe('disciplina', () => {
  it('completa nome curto e cor', () => {
    const d = normalizeDiscipline({ code: ' med01 ', name: 'Anatomia  Humana' }, [DISCIPLINE_PALETTE[0]!])
    expect(d).toEqual({ code: 'MED01', name: 'Anatomia Humana', shortName: 'Anatomia', color: DISCIPLINE_PALETTE[1] })
    expect(validateDiscipline(d)).toEqual([])
  })
  it('recusa código, nome curto e cor inválidos', () => {
    expect(validateDiscipline({ code: 'MED 01', name: 'X', shortName: 'x'.repeat(25), color: 'azul' })).toEqual(['codigo', 'nome_curto', 'cor'])
  })
  it('recomeça a paleta quando todas foram usadas', () => {
    expect(nextColor([...DISCIPLINE_PALETTE])).toBe(DISCIPLINE_PALETTE[0])
  })
})

describe('planilha de alunos', () => {
  it('detecta o separador', () => {
    expect(detectSeparator('codigo\tnome')).toBe('\t')
    expect(detectSeparator('codigo;nome')).toBe(';')
    expect(detectSeparator('codigo,nome')).toBe(',')
  })
  it('lê CSV com aspas, acentos no cabeçalho e linhas em branco', () => {
    const r = parseRoster('﻿Matrícula;Nome;Turma;Subturma\n\n123;"Silva, Ana";a;a1\n456;Bruno  Lima;B;\n')
    expect(r).toEqual({
      ok: true,
      rows: [
        { line: 3, codigo: '123', nome: 'Silva, Ana', turma: 'A', subturma: 'A1', situacao: 'CURSANDO' },
        { line: 4, codigo: '456', nome: 'Bruno Lima', turma: 'B', subturma: '', situacao: 'CURSANDO' },
      ],
    })
  })
  it('lê o que foi colado do Excel (tabulação)', () => {
    const r = parseRoster('codigo\tnome\tsituacao\n1\tAna\ttrancado')
    expect(r.ok && r.rows[0]).toMatchObject({ codigo: '1', nome: 'Ana', situacao: 'TRANCADO' })
  })
  it('exige cabeçalho com código e nome', () => {
    expect(parseRoster('123,Ana').ok).toBe(false)
    expect(parseRoster('').ok).toBe(false)
    expect(parseRoster('codigo,nome\n').ok).toBe(false)
  })
  it('aponta os problemas de cada linha', () => {
    const r = parseRoster('codigo,nome,turma,subturma\n1,Ana,A,A1\n1,Bia,A,\n,Caio,B,\n2,,Z,Z9\n3 3,Duda,,')
    if (!r.ok) throw new Error('parse')
    const groups = { turmas: new Set(['A', 'B']), subturmas: new Set(['A1']) }
    expect(validateRoster(r.rows, groups)).toEqual([
      ['codigo_repetido'],
      ['codigo_repetido'],
      ['sem_codigo'],
      ['sem_nome', 'turma_inexistente', 'subturma_inexistente'],
      ['codigo_invalido'],
    ])
  })
})
