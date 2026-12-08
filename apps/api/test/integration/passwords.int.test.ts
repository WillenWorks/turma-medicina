import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

const FIRST = 'cafe forte antes da anatomia'
const SECOND = 'ornitorrinco azul no plantao'
const THIRD = 'girafa de jaleco na biblioteca'

let user: UserRow

/** O mailer de desenvolvimento imprime o assunto, que começa pelo código. */
async function codeFor(email: string): Promise<string> {
  const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
  try {
    await c.emailLoginManager.requestCode(email)
    const line = spy.mock.calls.map((args) => String(args[0])).find((l) => l.includes(email))
    const code = line?.match(/\] (\d{6}) /)?.[1]
    if (!code) throw new Error('código não apareceu no log do mailer')
    return code
  } finally {
    spy.mockRestore()
  }
}

async function session(token: string) {
  const s = await c.sessions.lookup(token)
  if (!s) throw new Error('sessão não encontrada')
  return { id: s.id, requiresPassword: s.requiresPassword }
}

beforeAll(async () => {
  user = await makeUser(c)
})

describe('entrar com senha (spec 0017)', () => {
  it('sem senha: status needs_password e o login por senha falha com a mensagem genérica', async () => {
    expect(await c.authManager.statusOf(user)).toBe('needs_password')
    await expect(c.passwordManager.login(user.email, FIRST)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha incorretos.' })
  })

  it('primeiro acesso: código → cria senha (recusa senha fraca) → libera', async () => {
    const opened = await c.emailLoginManager.verify(user.email, await codeFor(user.email))
    expect(opened.status).toBe('needs_password')
    const s = await session(opened.sessionToken)
    expect(s.requiresPassword).toBe(false)

    await expect(c.passwordManager.setPassword(user, s, { password: 'teste12345' })).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await c.passwordManager.setPassword(user, s, { password: FIRST })).toBe('active')
    expect(await c.passwordManager.hasPassword(user.id)).toBe(true)
  })

  it('login certo abre sessão; e-mail sem conta e senha errada dão a mesma resposta', async () => {
    const ok = await c.passwordManager.login(user.email.toUpperCase(), FIRST)
    expect(ok.status).toBe('active')
    expect(await c.sessions.lookup(ok.sessionToken)).not.toBeNull()
    await expect(c.passwordManager.login(user.email, 'senha errada qualquer')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(c.passwordManager.login('ninguem.aqui@unifacvest.edu.br', FIRST)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(c.passwordManager.login('x@gmail.com', FIRST)).rejects.toMatchObject({ code: 'DOMAIN_NOT_ALLOWED' })
  })

  it('5 erros bloqueiam o e-mail por 15 min — até com a senha certa (existindo conta ou não)', async () => {
    const other = await makeUser(c)
    for (let i = 0; i < 5; i++) {
      await expect(c.passwordManager.login(other.email, `errada numero ${i}`)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
      await expect(c.passwordManager.login('fantasma.x@unifacvest.edu.br', 'qualquer coisa')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    }
    await expect(c.passwordManager.login(other.email, FIRST)).rejects.toMatchObject({ code: 'RATE_LIMITED' })
    await expect(c.passwordManager.login('fantasma.x@unifacvest.edu.br', 'qualquer coisa')).rejects.toMatchObject({ code: 'RATE_LIMITED' })
  })

  it('esqueci a senha: código abre sessão restrita; senha nova derruba os outros aparelhos e libera o login', async () => {
    const phone = await c.passwordManager.login(user.email, FIRST)
    const reset = await c.emailLoginManager.verify(user.email, await codeFor(user.email))
    expect(reset.status).toBe('needs_password')
    const s = await session(reset.sessionToken)
    expect(s.requiresPassword).toBe(true)

    // Na sessão restrita não se pede a senha atual (a pessoa esqueceu).
    expect(await c.passwordManager.setPassword(user, s, { password: SECOND })).toBe('active')
    expect(await c.sessions.lookup(phone.sessionToken)).toBeNull()
    expect((await c.sessions.lookup(reset.sessionToken))?.requiresPassword).toBe(false)
    await expect(c.passwordManager.login(user.email, FIRST)).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    expect((await c.passwordManager.login(user.email, SECOND)).status).toBe('active')
  })

  it('trocar a senha numa sessão normal exige a atual e uma senha diferente', async () => {
    const login = await c.passwordManager.login(user.email, SECOND)
    const s = await session(login.sessionToken)
    await expect(c.passwordManager.setPassword(user, s, { password: THIRD })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(c.passwordManager.setPassword(user, s, { password: THIRD, currentPassword: FIRST })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
    await expect(c.passwordManager.setPassword(user, s, { password: SECOND, currentPassword: SECOND })).rejects.toMatchObject({ code: 'VALIDATION' })
    expect(await c.passwordManager.setPassword(user, s, { password: THIRD, currentPassword: SECOND })).toBe('active')
  })

  it('"Desconectar outros aparelhos" mantém só a sessão atual', async () => {
    const a = await c.passwordManager.login(user.email, THIRD)
    const b = await c.passwordManager.login(user.email, THIRD)
    const revoked = await c.passwordManager.revokeOthers(user, await session(a.sessionToken))
    expect(revoked).toBeGreaterThanOrEqual(1)
    expect(await c.sessions.lookup(a.sessionToken)).not.toBeNull()
    expect(await c.sessions.lookup(b.sessionToken)).toBeNull()
  })

  it('renovar estende a validade da sessão', async () => {
    const a = await c.passwordManager.login(user.email, THIRD)
    const before = (await c.sessions.lookup(a.sessionToken))?.expiresAt
    await c.sessions.renew((await session(a.sessionToken)).id)
    const after = (await c.sessions.lookup(a.sessionToken))?.expiresAt
    expect(after && before && after.getTime() >= before.getTime()).toBe(true)
  })
})
