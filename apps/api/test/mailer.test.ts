import { afterEach, describe, expect, it, vi } from 'vitest'
import { BrevoApiMailer, parseSender } from '../src/services/mailer'

describe('parseSender', () => {
  it('separa nome e e-mail', () => {
    expect(parseSender('Medicina 2026-2032 <turma@exemplo.com>')).toEqual({ name: 'Medicina 2026-2032', email: 'turma@exemplo.com' })
  })
  it('aceita só o e-mail', () => {
    expect(parseSender('turma@exemplo.com')).toEqual({ name: undefined, email: 'turma@exemplo.com' })
  })
})

describe('BrevoApiMailer', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('envia pela API HTTPS do Brevo com a chave no cabeçalho', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"messageId":"x"}', { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    await new BrevoApiMailer('chave-123', 'Turma <turma@exemplo.com>').send('aluno@unifacvest.edu.br', 'Assunto', 'texto', '<p>html</p>')

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.brevo.com/v3/smtp/email')
    expect((init.headers as Record<string, string>)['api-key']).toBe('chave-123')
    expect(JSON.parse(String(init.body))).toEqual({
      sender: { name: 'Turma', email: 'turma@exemplo.com' },
      to: [{ email: 'aluno@unifacvest.edu.br' }],
      subject: 'Assunto',
      textContent: 'texto',
      htmlContent: '<p>html</p>',
    })
  })

  it('erro do Brevo vira mensagem amigável (sem vazar detalhes)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"message":"sender invalid"}', { status: 400 })))
    await expect(new BrevoApiMailer('k', 'turma@exemplo.com').send('a@b.c', 's', 't')).rejects.toMatchObject({ code: 'EMAIL_UNAVAILABLE' })
  })
})
