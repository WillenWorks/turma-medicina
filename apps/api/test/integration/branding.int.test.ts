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

// Marca da turma (spec 0026): nome, frase, cor e logo por turma.
let c: ReturnType<typeof createContainer>
let app: Awaited<ReturnType<typeof buildApp>>
const tag = Date.now().toString(36)
const slug = `mk-${tag}`
const other = `ml-${tag}`
const host = `${slug}.memorymed.cloud`
let adminToken = ''
let liderToken = ''
// PNG 1x1 transparente.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='

beforeAll(async () => {
  c = createContainer({ ...loadConfig(), DATABASE_URL: inject('databaseUrl'), DATABASE_SSL: false })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  app = await buildApp(c)
  for (const s of [slug, other]) {
    const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES (${s}, ${s}) RETURNING id`)
    await c.db.execute(sql`INSERT INTO cohorts (organization_id, name, slug, email_domain) VALUES (${org.rows[0]!.id}::uuid, ${'Turma ' + s}, ${s}, 'mk.edu.br')`)
  }
  const id = (await c.db.execute<{ id: string }>(sql`SELECT id FROM cohorts WHERE slug = ${slug}`)).rows[0]!.id
  await runWithCohort(id, async () => {
    const admin = await c.users.insert({ email: `adm.${tag}@mk.edu.br`, googleSub: null, name: 'Adm', avatarUrl: null, role: 'admin', studentId: null })
    const lider = await c.users.insert({ email: `li.${tag}@mk.edu.br`, googleSub: null, name: 'Li', avatarUrl: null, role: 'lider', studentId: null })
    await c.db.insert(userPasswords).values([admin, lider].map((u) => ({ userId: u.id, passwordHash: 'x' })))
    adminToken = await c.sessions.create(admin.id)
    liderToken = await c.sessions.create(lider.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const post = (url: string, payload: object, token?: string) =>
  app.inject({ method: 'POST', url, payload, headers: { host }, cookies: token ? { [SESSION_COOKIE]: token } : {} })
const options = async (h = host) =>
  (await app.inject({ method: 'GET', url: '/auth/options', headers: { host: h } })).json() as {
    cohort: { name: string; tagline: string; color: string | null; crest: string; initials: string; logo_url: string | null; is_default: boolean }
  }

describe('marca da turma', () => {
  it('turma nova mostra as iniciais e o verde padrão', async () => {
    const o = await options()
    expect(o.cohort).toMatchObject({ crest: 'initials', color: null, logo_url: null, is_default: false })
  })

  it('só o admin da turma muda a marca', async () => {
    expect((await post('/cohort/branding', { color: '#1e3a8a' }, liderToken)).statusCode).toBe(403)
    expect((await post('/cohort/branding', { color: '#1e3a8a' })).statusCode).toBe(401)
  })

  it('nome, frase e cor aparecem na tela de entrada', async () => {
    const res = await post('/cohort/branding', { display_name: 'Medicina Uniplac 2027', tagline: 'Turma XXI', color: '#1e3a8a' }, adminToken)
    expect(res.statusCode).toBe(200)
    const o = await options()
    expect(o.cohort).toMatchObject({ name: 'Medicina Uniplac 2027', tagline: 'Turma XXI', color: '#1e3a8a', initials: 'MU' })
    expect((await options(`${other}.memorymed.cloud`)).cohort.color).toBeNull()
  })

  it('recusa cor inválida e imagem que não é PNG/JPG/WebP', async () => {
    expect((await post('/cohort/branding', { color: 'azul' }, adminToken)).statusCode).toBe(400)
    const svg = 'data:image/png;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')
    expect((await post('/cohort/branding', { logo: svg }, adminToken)).statusCode).toBe(400)
  })

  it('logo enviado vira o brasão e é servido como imagem', async () => {
    expect((await post('/cohort/branding', { logo: `data:image/png;base64,${PNG}` }, adminToken)).statusCode).toBe(200)
    const o = await options()
    expect(o.cohort.crest).toBe('logo')
    expect(o.cohort.logo_url).toMatch(/^\/cohort\/logo\?v=[0-9a-f]{12}$/)
    const img = await app.inject({ method: 'GET', url: o.cohort.logo_url!, headers: { host } })
    expect(img.statusCode).toBe(200)
    expect(img.headers['content-type']).toBe('image/png')
    expect(img.rawPayload.equals(Buffer.from(PNG, 'base64'))).toBe(true)
    expect((await app.inject({ method: 'GET', url: '/cohort/logo', headers: { host: `${other}.memorymed.cloud` } })).statusCode).toBe(404)
  })

  it('tirar o logo e a cor volta ao padrão', async () => {
    expect((await post('/cohort/branding', { logo: null, color: null }, adminToken)).statusCode).toBe(200)
    const o = await options()
    expect(o.cohort).toMatchObject({ crest: 'initials', color: null, logo_url: null })
  })
})
