import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inject } from 'vitest'
import { buildApp } from '../../src/app'
import { loadConfig } from '../../src/config'
import { createContainer } from '../../src/container'
import { TURMA_1_ID } from '../../src/lib/tenant-rules'
import { SESSION_COOKIE } from '../../src/plugins/auth'

// Acesso geral da plataforma de testes (AdminMed): senha definida no 1º acesso com o código do servidor.
const TOKEN = 'codigo-de-configuracao-teste'
let c: ReturnType<typeof createContainer>
let app: Awaited<ReturnType<typeof buildApp>>
const PLATFORM = 'plataforma.memorymed.cloud'
const PASSWORD = 'jaleco azul no plantao de domingo'

beforeAll(async () => {
  c = createContainer({
    ...loadConfig(),
    DATABASE_URL: inject('databaseUrl'),
    DATABASE_SSL: false,
    GENERAL_ACCESS_LOGIN: 'AdminMed',
    GENERAL_ACCESS_SETUP_TOKEN: TOKEN,
    COHORT_SIGNUP_ENABLED: true,
    PLATFORM_ADMIN_EMAILS: [],
  })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  app = await buildApp(c)
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const post = (url: string, payload: object, host = PLATFORM, token?: string) =>
  app.inject({ method: 'POST', url, payload, headers: { host }, cookies: token ? { [SESSION_COOKIE]: token } : {} })
const status = async () => (await app.inject({ method: 'GET', url: '/platform/access/status', headers: { host: PLATFORM } })).json()
const cookieOf = (res: { cookies: Array<{ name: string; value: string }> }) => res.cookies.find((k) => k.name === SESSION_COOKIE)?.value

describe('acesso geral (AdminMed)', () => {
  it('começa sem senha e não existe no endereço de uma turma', async () => {
    expect(await status()).toEqual({ enabled: true, configured: false, login: 'AdminMed' })
    const onCohort = await app.inject({ method: 'GET', url: '/platform/access/status', headers: { host: 't1.memorymed.cloud' } })
    expect(onCohort.json()).toMatchObject({ enabled: false })
    expect((await post('/platform/access/login', { login: 'AdminMed', password: PASSWORD })).statusCode).toBe(401)
  })

  it('primeiro acesso exige o código e já entra como admin e dono da plataforma', async () => {
    expect((await post('/platform/access/setup', { token: 'errado', password: PASSWORD })).statusCode).toBe(403)
    const res = await post('/platform/access/setup', { token: TOKEN, password: PASSWORD })
    expect(res.json()).toEqual({ status: 'active' })
    const token = cookieOf(res)!
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { host: PLATFORM }, cookies: { [SESSION_COOKIE]: token } })
    expect(me.json()).toMatchObject({ user: { name: 'AdminMed', role: 'admin' } })
    const admin = await app.inject({ method: 'GET', url: '/platform/requests/me', headers: { host: PLATFORM }, cookies: { [SESSION_COOKIE]: token } })
    expect(admin.json()).toEqual({ platform_admin: true })
    expect(await status()).toMatchObject({ configured: true })
  })

  it('depois pede usuário e senha; o código não redefine a senha', async () => {
    expect((await post('/platform/access/setup', { token: TOKEN, password: 'outra senha qualquer de teste' })).statusCode).toBe(409)
    expect((await post('/platform/access/login', { login: 'AdminMed', password: 'errada demais' })).statusCode).toBe(401)
    expect((await post('/platform/access/login', { login: 'outro', password: PASSWORD })).statusCode).toBe(401)
    const ok = await post('/platform/access/login', { login: 'adminmed', password: PASSWORD })
    expect(ok.json()).toEqual({ status: 'active' })
  })
})
