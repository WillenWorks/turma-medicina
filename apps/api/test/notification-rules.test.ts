import { describe, expect, it } from 'vitest'
import { whatsappShareUrl, whatsappText } from '@turma/shared'
import { reminderKey, withLeadership } from '../src/lib/notification-rules'

describe('reminderKey', () => {
  it('chave anti-duplicação estável', () => {
    expect(reminderKey('event', 'e1', '3d')).toBe('reminder:event:e1:3d')
    expect(reminderKey('task', 't1', 'manha')).toBe('reminder:task:t1:manha')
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
  const r = (id: string) => ({ id, email: `${id}@x`, preferences: {} })

  it('junta a liderança ao público, sem repetir quem já está nele', () => {
    const out = withLeadership([r('aluno1'), r('lider')], [r('lider'), r('vice'), r('admin')], null)
    expect(out.map((x) => x.id).sort()).toEqual(['admin', 'aluno1', 'lider', 'vice'])
  })

  it('nunca avisa quem fez a ação', () => {
    const out = withLeadership([r('aluno1')], [r('vice'), r('lider')], 'lider')
    expect(out.map((x) => x.id).sort()).toEqual(['aluno1', 'vice'])
  })
})
