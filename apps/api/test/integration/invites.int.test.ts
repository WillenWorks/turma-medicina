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

// Convite por link (spec 0025): libera e-mail de fora do domínio só na turma do convite.
let c: ReturnType<typeof createContainer>
let app: Awaited<ReturnType<typeof buildApp>>
const tag = Date.now().toString(36)
const slug = `cv-${tag}`
const other = `cw-${tag}`
const host = `${slug}.memorymed.cloud`
const guest = `convidado.${tag}@gmail.com`
let adminToken = ''
let studentToken = ''

beforeAll(async () => {
  c = createContainer({ ...loadConfig(), DATABASE_URL: inject('databaseUrl'), DATABASE_SSL: false, DEMO_LOGIN_ENABLED: true })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  app = await buildApp(c)
  for (const s of [slug, other]) {
    const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES (${s}, ${s}) RETURNING id`)
    await c.db.execute(sql`INSERT INTO cohorts (organization_id, name, slug, email_domain) VALUES (${org.rows[0]!.id}::uuid, ${s}, ${s}, 'cv.edu.br')`)
  }
  const id = (await c.db.execute<{ id: string }>(sql`SELECT id FROM cohorts WHERE slug = ${slug}`)).rows[0]!.id
  await runWithCohort(id, async () => {
    const admin = await c.users.insert({ email: `adm.${tag}@cv.edu.br`, googleSub: null, name: 'Adm', avatarUrl: null, role: 'admin', studentId: null })
    const st = await c.db.execute<{ id: string }>(sql`INSERT INTO students (codigo, nome, nome_normalizado) VALUES ('S1', 'ALUNA S', 'aluna s') RETURNING id`)
    const student = await c.users.insert({ email: `al.${tag}@cv.edu.br`, googleSub: null, name: 'Al', avatarUrl: null, role: 'lider', studentId: st.rows[0]!.id })
    await c.db.insert(userPasswords).values([admin, student].map((u) => ({ userId: u.id, passwordHash: 'x' })))
    adminToken = await c.sessions.create(admin.id)
    studentToken = await c.sessions.create(student.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const post = (url: string, payload: object, opts: { token?: string; h?: string } = {}) =>
  app.inject({ method: 'POST', url, payload, headers: { host: opts.h ?? host }, cookies: opts.token ? { [SESSION_COOKIE]: opts.token } : {} })
const tokenOf = (url: string) => new URL(url).searchParams.get('convite')!

describe('convite por link', () => {
  let invite = ''
  let inviteId = ''

  it('só o admin da turma cria; o link é do endereço da turma', async () => {
    expect((await post('/invites/create', {}, { token: studentToken })).statusCode).toBe(403)
    const res = await post('/invites/create', { label: 'Calouros', days: 7, max_uses: 2 }, { token: adminToken })
    const body = res.json() as { id: string; url: string }
    expect(body.url.startsWith(`https://${host}/?convite=`)).toBe(true)
    invite = tokenOf(body.url)
    inviteId = body.id
    const check = await app.inject({ method: 'GET', url: `/invites/check?token=${invite}`, headers: { host } })
    expect(check.json()).toEqual({ valid: true, message: null })
  })

  it('sem convite, e-mail de fora do domínio não entra', async () => {
    expect((await post('/auth/dev-login', { email: guest, name: 'Convidado' })).statusCode).toBe(403)
  })

  it('convite de outra turma não vale', async () => {
    const res = await post('/auth/dev-login', { email: guest, name: 'Convidado', invite }, { h: `${other}.memorymed.cloud` })
    expect(res.statusCode).toBe(403)
  })

  it('com convite entra (como aluno a confirmar) e depois entra sem convite', async () => {
    const res = await post('/auth/dev-login', { email: guest, name: 'Convidado', invite })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({ status: 'needs_password' })
    const again = await post('/auth/dev-login', { email: guest, name: 'Convidado' })
    expect(again.statusCode).toBe(200)
    const list = (await post('/invites/list', {}, { token: adminToken })).json() as { items: Array<{ id: string; uses: number; state: string }> }
    expect(list.items.find((i) => i.id === inviteId)).toMatchObject({ uses: 1, state: 'ativo' })
  })

  it('cancelado deixa de valer', async () => {
    expect((await post(`/invites/revoke?id=${inviteId}`, {}, { token: adminToken })).statusCode).toBe(200)
    const res = await post('/auth/dev-login', { email: `outro.${tag}@gmail.com`, name: 'Outro', invite })
    expect(res.statusCode).toBe(403)
    expect(res.json()).toMatchObject({ error: { message: 'Este convite foi cancelado pela liderança da turma.' } })
  })
})
