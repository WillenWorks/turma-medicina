import { describe, expect, it } from 'vitest'
import { emailByDefault } from '@turma/shared'
import { changedFields, changeSummary, retiredReminderKey, type ChangeSnapshot } from '../src/lib/change-rules'
import { reminderKey, reminderKeyPrefix } from '../src/lib/notification-rules'

const base: ChangeSnapshot = {
  type: 'prova',
  title: 'P1 de Anatomia',
  description: 'Membro superior',
  at: new Date('2026-12-10T11:00:00Z'),
  allDay: false,
  disciplineId: 'd1',
  groupId: null,
}

describe('changedFields', () => {
  it('nada mudou → lista vazia', () => {
    expect(changedFields(base, { ...base, at: new Date(base.at as Date) })).toEqual([])
  })

  it('detecta mudança de data, de "dia todo" e de prazo removido', () => {
    expect(changedFields(base, { ...base, at: new Date('2026-12-17T11:00:00Z') })).toEqual(['data'])
    expect(changedFields(base, { ...base, allDay: true })).toEqual(['data'])
    expect(changedFields(base, { ...base, at: null })).toEqual(['data'])
  })

  it('detecta os demais campos, na ordem fixa', () => {
    const after = { ...base, title: 'P1', description: null, disciplineId: 'd2', groupId: 'g1', type: 'trabalho' as const }
    expect(changedFields(base, after)).toEqual(['titulo', 'tipo', 'detalhes', 'disciplina', 'turma'])
  })

  it('mudar só o fim conta como "horário de término", não como data', () => {
    const fields = changedFields({ ...base, endAt: null }, { ...base, endAt: new Date('2026-12-10T13:00:00Z') })
    expect(fields).toEqual(['fim'])
    expect(changeSummary(fields, { dateLabel: 'data', before: 'qui 10/12, 08:00', after: 'qui 10/12, 08:00' })).toBe(
      'Data: qui 10/12, 08:00 · Mudou: horário de término.',
    )
  })

  it('detalhes vazios e nulos são a mesma coisa', () => {
    expect(changedFields({ ...base, description: '' }, { ...base, description: null })).toEqual([])
  })
})

describe('changeSummary', () => {
  it('data mudou: nova e antiga', () => {
    expect(changeSummary(['data'], { dateLabel: 'data', before: 'qui 10/12, 08:00', after: 'qui 17/12, 08:00' })).toBe(
      'Nova data: qui 17/12, 08:00 (antes: qui 10/12, 08:00)',
    )
  })

  it('data mudou junto com outros campos', () => {
    expect(changeSummary(['data', 'titulo', 'detalhes'], { dateLabel: 'data', before: 'qui 10/12', after: 'sex 11/12' })).toBe(
      'Nova data: sex 11/12 (antes: qui 10/12)\nTambém mudou: título, detalhes.',
    )
  })

  it('só outros campos: mostra a data atual', () => {
    expect(changeSummary(['titulo'], { dateLabel: 'data', before: 'qui 10/12, 08:00', after: 'qui 10/12, 08:00' })).toBe(
      'Data: qui 10/12, 08:00 · Mudou: título.',
    )
  })

  it('prazo de tarefa adicionado ou removido', () => {
    expect(changeSummary(['data'], { dateLabel: 'prazo', before: null, after: 'sex 11/12, 23:59' })).toBe('Novo prazo: sex 11/12, 23:59 (antes: sem prazo)')
    expect(changeSummary(['data'], { dateLabel: 'prazo', before: 'sex 11/12, 23:59', after: null })).toBe('Novo prazo: sem prazo (antes: sex 11/12, 23:59)')
  })

  it('tarefa sem prazo e só o título mudou', () => {
    expect(changeSummary(['titulo'], { dateLabel: 'prazo', before: null, after: null })).toBe('Mudou: título.')
  })
})

describe('emailByDefault', () => {
  it('prova e trabalho vão por e-mail; o resto não', () => {
    expect(emailByDefault('prova')).toBe(true)
    expect(emailByDefault('trabalho')).toBe(true)
    expect(emailByDefault('evento')).toBe(false)
    expect(emailByDefault('aula_extra')).toBe(false)
  })
})

describe('lembretes após mudança de data', () => {
  it('prefixo cobre as chaves de 1 e 3 dias do item', () => {
    expect(reminderKey('event', 'e1', '3d').startsWith(reminderKeyPrefix('event', 'e1'))).toBe(true)
    expect(reminderKey('event', 'e1', '1d').startsWith(reminderKeyPrefix('event', 'e1'))).toBe(true)
    expect(reminderKey('event', 'e10', '1d').startsWith(reminderKeyPrefix('event', 'e1'))).toBe(false)
  })

  it('chave aposentada mantém a original como prefixo e fica diferente dela', () => {
    const key = reminderKey('event', 'e1', '3d')
    const retired = retiredReminderKey(key, new Date('2026-12-08T12:00:00Z'))
    expect(retired).toBe(`${key}:substituido:1796731200000`)
  })
})
