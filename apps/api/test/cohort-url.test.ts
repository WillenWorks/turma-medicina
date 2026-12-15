import { describe, expect, it } from 'vitest'
import { forCohort } from '../src/lib/cohort-url'

describe('forCohort', () => {
  it('sem turma em contexto (ou turma padrão) mantém o endereço', () => {
    expect(forCohort('https://t1.memorymed.cloud/api', null)).toBe('https://t1.memorymed.cloud/api')
  })
  it('troca só o host e mantém o caminho', () => {
    expect(forCohort('https://plataforma.memorymed.cloud/api', 'https://turma-21.plataforma.memorymed.cloud')).toBe(
      'https://turma-21.plataforma.memorymed.cloud/api',
    )
    expect(forCohort('https://plataforma.memorymed.cloud', 'https://turma-21.plataforma.memorymed.cloud')).toBe(
      'https://turma-21.plataforma.memorymed.cloud',
    )
  })
})
