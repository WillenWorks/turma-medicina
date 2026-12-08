import { describe, expect, it } from 'vitest'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  KIND_CATEGORY,
  NOTIFICATION_KINDS,
  resolvePreferences,
} from '@turma/shared'
import { preferencesRequest } from '@turma/shared/schemas'

const N = DEFAULT_NOTIFICATION_PREFERENCES

describe('preferências de notificação (spec 0013)', () => {
  it('padrões: e-mail imediato para provas/aulas/avisos/lembretes, desligado para tarefas/grupos/mural; push tudo ligado', () => {
    expect(N.email).toEqual({ provas: 'imediato', tarefas: 'desligado', aulas: 'imediato', avisos: 'imediato', grupos: 'desligado', mural: 'desligado', lembretes: 'imediato' })
    expect(Object.values(N.push).every(Boolean)).toBe(true)
    expect(N.quiet).toEqual({ enabled: true, start: '22:00', end: '07:00' })
    expect(N.reminders).toEqual({ exam: ['3d', '1d'], task: ['1d'] })
    expect(N.digest).toEqual({ tomorrow: false, email: true, push: true })
  })

  it('todo tipo de aviso pertence a uma categoria', () => {
    for (const kind of NOTIFICATION_KINDS) expect(KIND_CATEGORY[kind]).toBeDefined()
    expect(KIND_CATEGORY.event_updated).toBe('provas')
    expect(KIND_CATEGORY.reminder_task).toBe('lembretes')
  })

  it('completa o que falta e ignora valores inválidos, campo a campo', () => {
    const p = resolvePreferences({
      notifications: { email: { tarefas: 'resumo', provas: 'spam' }, push: { grupos: false }, quiet: { enabled: false, start: '25:00' }, reminders: { exam: ['manha', 'xx'], task: [] } },
    }).notifications
    expect(p.email.tarefas).toBe('resumo')
    expect(p.email.provas).toBe('imediato')
    expect(p.push.grupos).toBe(false)
    expect(p.push.provas).toBe(true)
    expect(p.quiet).toEqual({ enabled: false, start: '22:00', end: '07:00' })
    expect(p.reminders).toEqual({ exam: ['manha'], task: [] })
  })

  it('pedido aceita o bloco completo de notificações e recusa formato errado', () => {
    expect(preferencesRequest.safeParse({ notifications: N }).success).toBe(true)
    expect(preferencesRequest.safeParse({ notifications: { ...N, quiet: { enabled: true, start: '7h', end: '07:00' } } }).success).toBe(false)
    expect(preferencesRequest.safeParse({ notifications: { ...N, email: { ...N.email, provas: 'sempre' } } }).success).toBe(false)
  })
})
