import { describe, expect, it } from 'vitest'
import { cohortSlugFromHost, GLOBAL_TABLES, pickCohortSlug, rlsDecision, slugify, TENANT_TABLES, validateSlug } from '../src/lib/tenant-rules'

describe('slug de turma', () => {
  it('aceita minúsculas, números e hífen no meio', () => {
    expect(validateSlug('t1')).toBeNull()
    expect(validateSlug('med-ufsc-2027')).toBeNull()
    expect(validateSlug('a')).toBeNull()
  })
  it('recusa formato inválido', () => {
    for (const s of ['', 'T1', '-t1', 't1-', 't--1', 'tú', 'a b', 'x'.repeat(41)]) expect(validateSlug(s)).toBe('formato')
  })
  it('recusa subdomínios reservados', () => {
    expect(validateSlug('dev')).toBe('reservado')
    expect(validateSlug('www')).toBe('reservado')
    expect(validateSlug('api')).toBe('reservado')
  })
  it('sugere slug a partir do nome', () => {
    expect(slugify('Medicina 2026/2 — Turma A')).toBe('medicina-2026-2-turma-a')
    expect(slugify('  Atlética São Lucas!! ')).toBe('atletica-sao-lucas')
    expect(slugify('x'.repeat(39) + ' y')).toBe('x'.repeat(39))
  })
})

describe('turma pelo endereço', () => {
  const base = 'memorymed.cloud'
  it('lê o subdomínio', () => {
    expect(cohortSlugFromHost('t1.memorymed.cloud', base)).toBe('t1')
    expect(cohortSlugFromHost('T2.MemoryMed.cloud:443', base)).toBe('t2')
    expect(cohortSlugFromHost('t1.memorymed.cloud.', base)).toBe('t1')
  })
  it('fora do domínio, subdomínio reservado ou aninhado: sem turma', () => {
    expect(cohortSlugFromHost('localhost:5173', base)).toBeNull()
    expect(cohortSlugFromHost('memorymed.cloud', base)).toBeNull()
    expect(cohortSlugFromHost('dev.memorymed.cloud', base)).toBeNull()
    expect(cohortSlugFromHost('a.b.memorymed.cloud', base)).toBeNull()
    expect(cohortSlugFromHost('t1.memorymed.cloud.evil.com', base)).toBeNull()
    expect(cohortSlugFromHost('xt1memorymed.cloud', base)).toBeNull()
    expect(cohortSlugFromHost(undefined, base)).toBeNull()
  })
})

describe('classificação das tabelas', () => {
  it('nenhuma tabela é ao mesmo tempo da turma e global', () => {
    const g = new Set<string>(GLOBAL_TABLES)
    expect(TENANT_TABLES.filter((t) => g.has(t))).toEqual([])
    expect(new Set(TENANT_TABLES).size).toBe(TENANT_TABLES.length)
  })
})

describe('turma da requisição', () => {
  it('subdomínio de turma vence; o resto usa a turma padrão', () => {
    expect(pickCohortSlug('t2.memorymed.cloud', 'memorymed.cloud', 't1')).toBe('t2')
    expect(pickCohortSlug('dev.memorymed.cloud', 'memorymed.cloud', 't1')).toBe('t1')
    expect(pickCohortSlug('127.0.0.1:3402', 'memorymed.cloud', 't1')).toBe('t1')
  })
})

describe('isolamento no banco (RLS)', () => {
  it('usa o papel configurado', () => {
    expect(rlsDecision({ NODE_ENV: 'production', DB_RLS_ROLE: 'turma_rls' })).toEqual({ role: 'turma_rls' })
  })
  it('em produção, vazio é erro; off desliga de propósito', () => {
    expect(rlsDecision({ NODE_ENV: 'production', DB_RLS_ROLE: '' })).toMatchObject({ role: null, problem: expect.any(String) })
    expect(rlsDecision({ NODE_ENV: 'production', DB_RLS_ROLE: 'off' })).toEqual({ role: null, problem: null })
  })
  it('no computador, vazio só desliga', () => {
    expect(rlsDecision({ NODE_ENV: 'development', DB_RLS_ROLE: '' })).toEqual({ role: null, problem: null })
  })
})
