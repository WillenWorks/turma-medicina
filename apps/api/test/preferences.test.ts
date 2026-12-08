import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, mergePreferences, resolvePreferences } from '@turma/shared'
import { preferencesRequest } from '@turma/shared/schemas'

describe('resolvePreferences', () => {
  it('nada guardado → padrões (agenda semanal, tema automático, texto normal)', () => {
    expect(resolvePreferences({})).toEqual({ theme: 'auto', textSize: 'normal', agendaView: 'semana' })
    expect(resolvePreferences(null)).toEqual(DEFAULT_PREFERENCES)
  })

  it('usa o que foi guardado e completa o resto', () => {
    expect(resolvePreferences({ theme: 'escuro' })).toEqual({ ...DEFAULT_PREFERENCES, theme: 'escuro' })
  })

  it('ignora valores inválidos ou chaves estranhas vindas do banco', () => {
    expect(resolvePreferences({ theme: 'roxo', textSize: 3, foo: 'bar' })).toEqual(DEFAULT_PREFERENCES)
  })
})

describe('mergePreferences', () => {
  it('junta sem apagar o que já existia', () => {
    expect(mergePreferences({ theme: 'escuro', futura: { a: 1 } }, { textSize: 'grande' })).toEqual({
      theme: 'escuro',
      futura: { a: 1 },
      textSize: 'grande',
    })
  })

  it('ignora chaves indefinidas do pedido', () => {
    expect(mergePreferences({ theme: 'escuro' }, { theme: undefined })).toEqual({ theme: 'escuro' })
  })
})

describe('preferencesRequest', () => {
  it('aceita parte das preferências', () => {
    expect(preferencesRequest.parse({ theme: 'claro' })).toEqual({ theme: 'claro' })
    expect(preferencesRequest.parse({ notifyEmail: false })).toEqual({ notifyEmail: false })
  })

  it('recusa valores e chaves desconhecidos', () => {
    expect(preferencesRequest.safeParse({ theme: 'roxo' }).success).toBe(false)
    expect(preferencesRequest.safeParse({ admin: true }).success).toBe(false)
  })
})
