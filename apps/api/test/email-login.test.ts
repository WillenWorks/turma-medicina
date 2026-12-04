import { beforeEach, describe, expect, it } from 'vitest'
import { nameFromInstitutionalEmail } from '../src/lib/names'
import { EmailLoginManager, type EmailCodeRepository } from '../src/managers/email-login-manager'
import type { GoogleIdentity } from '../src/managers/auth-manager'

describe('nameFromInstitutionalEmail', () => {
  it('monta o nome a partir do padrão nome.sobrenome.aluno', () => {
    expect(nameFromInstitutionalEmail('willen.leolatto.aluno@unifacvest.edu.br')).toBe('Willen Leolatto')
    expect(nameFromInstitutionalEmail('larissa.sartor.aluno@unifacvest.edu.br')).toBe('Larissa Sartor')
  })
  it('aceita outros separadores e ignora números', () => {
    expect(nameFromInstitutionalEmail('maria_eduarda-busato2@unifacvest.edu.br')).toBe('Maria Eduarda Busato')
  })
})

interface Row {
  id: string
  email: string
  codeHash: string
  expiresAt: Date
  attempts: number
  consumedAt: Date | null
  createdAt: Date
}

function setup() {
  let clock = new Date('2026-12-04T15:00:00Z')
  const rows: Row[] = []
  const sent: { to: string; text: string }[] = []
  const logins: GoogleIdentity[] = []
  let nextCode = '123456'
  const repo: EmailCodeRepository = {
    async countSince(email, since) {
      return rows.filter((r) => r.email === email && r.createdAt >= since).length
    },
    async insert(email, codeHash, expiresAt) {
      rows.push({ id: String(rows.length + 1), email, codeHash, expiresAt, attempts: 0, consumedAt: null, createdAt: clock })
    },
    async latestActive(email, now) {
      return [...rows].reverse().find((r) => r.email === email && !r.consumedAt && r.expiresAt > now) ?? null
    },
    async incrementAttempts(id) {
      const r = rows.find((x) => x.id === id)
      if (r) r.attempts++
    },
    async consume(id) {
      const r = rows.find((x) => x.id === id)
      if (r) r.consumedAt = clock
    },
  }
  const manager = new EmailLoginManager({
    codes: repo,
    mailer: { async send(to, _subject, text) { sent.push({ to, text }) } },
    login: async (identity) => {
      logins.push(identity)
      return { status: 'active' as const, sessionToken: 'tok', user: { id: 'u1' } as never }
    },
    allowedDomain: 'unifacvest.edu.br',
    secret: 'segredo-de-teste-123',
    now: () => clock,
    generateCode: () => nextCode,
  })
  return {
    manager,
    rows,
    sent,
    logins,
    advance: (ms: number) => (clock = new Date(clock.getTime() + ms)),
    setCode: (c: string) => (nextCode = c),
  }
}

describe('EmailLoginManager', () => {
  let ctx: ReturnType<typeof setup>
  beforeEach(() => (ctx = setup()))

  it('envia código só para e-mail institucional', async () => {
    await expect(ctx.manager.requestCode('fulano@gmail.com')).rejects.toMatchObject({ code: 'DOMAIN_NOT_ALLOWED' })
    await ctx.manager.requestCode('  Willen.Leolatto.Aluno@unifacvest.edu.br ')
    expect(ctx.sent[0]?.to).toBe('willen.leolatto.aluno@unifacvest.edu.br')
    expect(ctx.sent[0]?.text).toContain('123456')
  })

  it('guarda só o hash do código', async () => {
    await ctx.manager.requestCode('willen.leolatto.aluno@unifacvest.edu.br')
    expect(ctx.rows[0]?.codeHash).not.toContain('123456')
  })

  it('entra com o código certo, usando o nome tirado do e-mail', async () => {
    await ctx.manager.requestCode('willen.leolatto.aluno@unifacvest.edu.br')
    const result = await ctx.manager.verify('willen.leolatto.aluno@unifacvest.edu.br', '123456')
    expect(result.status).toBe('active')
    expect(ctx.logins[0]).toMatchObject({ email: 'willen.leolatto.aluno@unifacvest.edu.br', name: 'Willen Leolatto', hostedDomain: 'unifacvest.edu.br', emailVerified: true })
  })

  it('o código só vale uma vez', async () => {
    await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    await ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '123456')
    await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '123456')).rejects.toMatchObject({ code: 'INVALID_CODE' })
  })

  it('recusa código errado e bloqueia após 5 tentativas', async () => {
    await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    for (let i = 0; i < 5; i++) {
      await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '000000')).rejects.toMatchObject({ code: 'INVALID_CODE' })
    }
    await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '123456')).rejects.toMatchObject({ code: 'INVALID_CODE' })
    expect(ctx.logins).toHaveLength(0)
  })

  it('código expira em 10 minutos', async () => {
    await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    ctx.advance(11 * 60_000)
    await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '123456')).rejects.toMatchObject({ code: 'INVALID_CODE' })
  })

  it('limita a 5 códigos por e-mail a cada 15 minutos', async () => {
    for (let i = 0; i < 5; i++) await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    await expect(ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    ctx.advance(16 * 60_000)
    await expect(ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')).resolves.toBeUndefined()
  })

  it('vale sempre o código mais recente', async () => {
    await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    ctx.setCode('654321')
    await ctx.manager.requestCode('a.b.aluno@unifacvest.edu.br')
    await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '123456')).rejects.toMatchObject({ code: 'INVALID_CODE' })
    await expect(ctx.manager.verify('a.b.aluno@unifacvest.edu.br', '654321')).resolves.toMatchObject({ status: 'active' })
  })
})
