import { describe, expect, it } from 'vitest'
import { whatsappShareUrl, whatsappText } from '@turma/shared'
import { dueReminders, reminderKey, withLeadership } from '../src/lib/notification-rules'

const NOW = new Date('2026-12-07T12:00:00Z')
const h = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000)

describe('dueReminders', () => {
  it('prova em até 24 h → lembrete de 1 dia', () => {
    expect(dueReminders(NOW, [{ ref: 'event', id: 'e1', at: h(20) }])).toEqual([{ ref: 'event', id: 'e1', window: '1d' }])
  })
  it('prova entre 24 h e 72 h → lembrete de 3 dias', () => {
    expect(dueReminders(NOW, [{ ref: 'event', id: 'e1', at: h(60) }])).toEqual([{ ref: 'event', id: 'e1', window: '3d' }])
  })
  it('nada para itens passados ou distantes', () => {
    expect(dueReminders(NOW, [{ ref: 'event', id: 'a', at: h(-1) }, { ref: 'event', id: 'b', at: h(100) }])).toEqual([])
  })
  it('tarefa só tem lembrete de 1 dia', () => {
    expect(dueReminders(NOW, [{ ref: 'task', id: 't1', at: h(60) }, { ref: 'task', id: 't2', at: h(10) }])).toEqual([{ ref: 'task', id: 't2', window: '1d' }])
  })
  it('chave anti-duplicação estável', () => {
    expect(reminderKey('event', 'e1', '3d')).toBe('reminder:event:e1:3d')
  })
})

describe('WhatsApp', () => {
  it('formata a mensagem com negrito, data e link', () => {
    const text = whatsappText({ title: 'P1 de Anatomia', when: 'qui 10/12, 08:00', body: 'Membro superior.', link: 'https://turma-medicina.vercel.app/agenda' })
    expect(text).toBe('*P1 de Anatomia*\n📅 qui 10/12, 08:00\nMembro superior.\n\n🔗 https://turma-medicina.vercel.app/agenda')
  })
  it('corta textos longos', () => {
    expect(whatsappText({ title: 'T', body: 'x'.repeat(1000) }).length).toBeLessThan(560)
  })
  it('gera link wa.me com texto codificado', () => {
    expect(whatsappShareUrl('Olá *turma*')).toBe('https://wa.me/?text=Ol%C3%A1%20*turma*')
  })
})

describe('withLeadership', () => {
  const r = (id: string) => ({ id, email: `${id}@x`, notifyEmail: true })

  it('junta a liderança ao público, sem repetir quem já está nele', () => {
    const out = withLeadership([r('aluno1'), r('lider')], [r('lider'), r('vice'), r('admin')], null)
    expect(out.map((x) => x.id).sort()).toEqual(['admin', 'aluno1', 'lider', 'vice'])
  })

  it('nunca avisa quem fez a ação', () => {
    const out = withLeadership([r('aluno1')], [r('vice'), r('lider')], 'lider')
    expect(out.map((x) => x.id).sort()).toEqual(['aluno1', 'vice'])
  })
})
