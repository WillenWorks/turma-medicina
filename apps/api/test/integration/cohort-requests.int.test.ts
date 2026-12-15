import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inject } from 'vitest'
import { buildApp } from '../../src/app'
import { loadConfig } from '../../src/config'
import { createContainer } from '../../src/container'
import { userPasswords } from '../../src/db/schema'
import { runWithCohort } from '../../src/lib/tenant-context'
import { TURMA_1_ID } from '../../src/lib/tenant-rules'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

// Cadastro self-service de turma (spec 0023): pedido → código → fila → aprovação cria a turma isolada.
const base = testContainer()
let admin: UserRow
let other: UserRow
let app: Awaited<ReturnType<typeof buildApp>>
let c: ReturnType<typeof createContainer>
const tag = Date.now().toString(36)
const PLATFORM = 'plataforma.memorymed.cloud'
const leaderEmail = `lider.${tag}@med.exemplo.edu.br`
const slug = `med-${tag}`

beforeAll(async () => {
  admin = await makeUser(base)
  other = await makeUser(base)
  // Senha criada: sem ela a sessão fica restrita a "crie sua senha" (spec 0017).
  await base.db.insert(userPasswords).values([admin, other].map((u) => ({ userId: u.id, passwordHash: 'x' })))
  c = createContainer({
    ...loadConfig(),
    DATABASE_URL: inject('databaseUrl'),
    DATABASE_SSL: false,
    COHORT_SIGNUP_ENABLED: true,
    PLATFORM_ADMIN_EMAILS: [admin.email],
    DEMO_LOGIN_ENABLED: true,
  })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  app = await buildApp(c)
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
  await base.pool.end()
})

const post = (url: string, body: unknown, opts: { host?: string; token?: string } = {}) =>
  app.inject({
    method: 'POST',
    url,
    payload: body as object,
    headers: { host: opts.host ?? PLATFORM },
    cookies: opts.token ? { [SESSION_COOKIE]: opts.token } : {},
  })

const request = (over: Record<string, unknown> = {}) => ({
  name: 'Líder Exemplo',
  email: leaderEmail,
  institution: 'Faculdade Exemplo',
  course: 'medicina',
  cohort_name: 'Medicina Exemplo 2027/1',
  slug,
  term_label: '2027/1',
  term_starts_on: '2027-02-15',
  groups: ['A', 'B', 'A1', 'A2'],
  ...over,
})

async function startAndVerify(body: Record<string, unknown>) {
  const started = await post('/platform/signup/start', body)
  expect(started.statusCode).toBe(200)
  const { id, demo_code } = started.json() as { id: string; demo_code: string }
  expect((await post('/platform/signup/verify', { id, code: demo_code })).json()).toEqual({ status: 'pending' })
  return id
}

describe('pedido de turma', () => {
  it('só existe no endereço da plataforma', async () => {
    expect((await post('/platform/signup/start', request(), { host: 't1.memorymed.cloud' })).statusCode).toBe(404)
  })

  it('recusa e-mail pessoal e endereço reservado', async () => {
    expect((await post('/platform/signup/start', request({ email: 'x@gmail.com' }))).statusCode).toBe(400)
    expect((await post('/platform/signup/start', request({ slug: 'dev' }))).statusCode).toBe(400)
  })

  it('código errado não confirma; o certo põe o pedido na fila', async () => {
    const started = await post('/platform/signup/start', request())
    const { id, demo_code } = started.json() as { id: string; demo_code: string }
    const wrong = demo_code === '000000' ? '111111' : '000000'
    expect((await post('/platform/signup/verify', { id, code: wrong })).statusCode).toBe(401)
    expect((await post('/platform/signup/verify', { id, code: demo_code })).json()).toEqual({ status: 'pending' })
    // Endereço reservado pelo pedido na fila.
    const check = await app.inject({ method: 'GET', url: `/platform/signup/slug?slug=${slug}`, headers: { host: PLATFORM } })
    expect(check.json()).toMatchObject({ available: false, suggestion: `${slug}-2` })
  })

  it('só o dono da plataforma vê a fila e aprova', async () => {
    const tokenOther = await base.sessions.create(other.id)
    expect((await post('/platform/requests/list', {}, { token: tokenOther })).statusCode).toBe(403)
    const token = await base.sessions.create(admin.id)
    const list = (await post('/platform/requests/list', {}, { token })).json() as { items: Array<{ id: string; slug: string; status: string }> }
    const item = list.items.find((i) => i.slug === slug)
    expect(item?.status).toBe('pending')

    const approved = await post(`/platform/requests/approve?id=${item!.id}`, {}, { token })
    expect(approved.statusCode).toBe(200)
    const { cohort_id } = approved.json() as { cohort_id: string }

    // Tudo da turma nova ficou nela (RLS), nada na turma 1.
    const counts = await runWithCohort(cohort_id, async () => ({
      terms: Number((await c.db.execute<{ n: string }>(sql`SELECT count(*) n FROM terms`)).rows[0]?.n),
      groups: Number((await c.db.execute<{ n: string }>(sql`SELECT count(*) n FROM class_groups`)).rows[0]?.n),
      a1Parent: (await c.db.execute<{ p: string }>(sql`
        SELECT p.code AS p FROM class_groups g JOIN class_groups p ON p.id = g.parent_id WHERE g.code = 'A1'`)).rows[0]?.p,
    }))
    expect(counts).toEqual({ terms: 1, groups: 5, a1Parent: 'A' })
    expect((await c.db.execute(sql`SELECT 1 FROM terms WHERE label = '2027/1'`)).rowCount).toBe(0)

    // Quem pediu a turma entra no endereço dela já como admin (aprova pedidos de acesso; spec 0025).
    const host = `${slug}.memorymed.cloud`
    const login = await post('/auth/dev-login', { email: leaderEmail, name: 'Líder Exemplo' }, { host })
    expect(login.statusCode).toBe(200)
    const cookie = login.cookies.find((k) => k.name === SESSION_COOKIE)!.value
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: { host }, cookies: { [SESSION_COOKIE]: cookie } })
    expect(me.json()).toMatchObject({ user: { email: leaderEmail, role: 'admin' } })

    // Aprovar de novo não cria outra turma.
    expect((await post(`/platform/requests/approve?id=${item!.id}`, {}, { token })).statusCode).toBe(404)
  })

  it('recusar não cria nada e libera o endereço', async () => {
    const s2 = `rec-${tag}`
    const id = await startAndVerify(request({ email: `outro.${tag}@med.exemplo.edu.br`, slug: s2 }))
    const token = await base.sessions.create(admin.id)
    const rj = await post(`/platform/requests/reject?id=${id}`, { reason: 'teste' }, { token })
    expect(rj.json()).toEqual({ status: 'rejected' })
    expect((await c.db.execute(sql`SELECT 1 FROM cohorts WHERE slug = ${s2}`)).rowCount).toBe(0)
    const check = await app.inject({ method: 'GET', url: `/platform/signup/slug?slug=${s2}`, headers: { host: PLATFORM } })
    expect(check.json()).toMatchObject({ available: true })
  })
})
