import { describe, expect, it } from 'vitest'
import { firstUnseen, hasSeenMessage, SEASONAL_TEMPLATES, seenCookieName, SIGNATURE, templatePublishAt } from './seasonal'
import type { SeasonalMessageResponse } from '@turma/shared'

const msg = (id: string): SeasonalMessageResponse => ({ id, title: 't', body: 'b', publishAt: '', showModal: true, sendEmail: false, publishedAt: '' })

describe('mensagens sazonais', () => {
  it('cookie curto por mensagem e leitura dos já vistos', () => {
    const id = '0b5c7c1e-1234-4abc-8def-000000000001'
    expect(seenCookieName(id)).toBe('turma_msg_0b5c7c1e')
    expect(hasSeenMessage(id, 'outro=1; turma_msg_0b5c7c1e=1')).toBe(true)
    expect(hasSeenMessage(id, 'turma_msg_ffffffff=1')).toBe(false)
    expect(firstUnseen([msg(id), msg('aaaaaaaa-0000-4000-8000-000000000000')], 'turma_msg_0b5c7c1e=1')?.id).toBe('aaaaaaaa-0000-4000-8000-000000000000')
    expect(firstUnseen([msg(id)], 'turma_msg_0b5c7c1e=1')).toBeNull()
  })

  it('modelos: meio-dia de Brasília (15:00 UTC) na próxima data', () => {
    const natal = SEASONAL_TEMPLATES.find((t) => t.id === 'natal')!
    const anoNovo = SEASONAL_TEMPLATES.find((t) => t.id === 'ano-novo')!
    const now = new Date('2026-12-20T21:00:00Z')
    expect(templatePublishAt(natal, now)).toBe('2026-12-24T15:00:00.000Z')
    expect(templatePublishAt(anoNovo, now)).toBe('2026-12-31T15:00:00.000Z')
    expect(templatePublishAt(natal, new Date('2026-12-26T12:00:00Z'))).toBe('2027-12-24T15:00:00.000Z')
  })

  it('as duas mensagens vêm assinadas e cabem no limite', () => {
    for (const t of SEASONAL_TEMPLATES) {
      expect(t.body.endsWith(SIGNATURE)).toBe(true)
      expect(t.body.length).toBeLessThan(3000)
      expect(t.title.length).toBeLessThan(150)
    }
  })
})
