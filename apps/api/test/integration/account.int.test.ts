import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app'
import { userPasswords } from '../../src/db/schema'
import { runWithCohort } from '../../src/lib/tenant-context'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import { testContainer } from './helpers'

// Direitos do titular e registro de ações (spec 0029), numa turma nova e isolada.
const c = testContainer()
const app = await buildApp(c)
const tag = Date.now().toString(36)
const slug = `lg-${tag}`
const host = `${slug}.memorymed.cloud`
let cohort = ''
let adminId = ''
let adminToken = ''
let studentUserId = ''
let studentToken = ''
let studentId = ''

beforeAll(async () => {
  const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org LG', ${slug}) RETURNING id`)
  const coh = await c.db.execute<{ id: string }>(sql`
    INSERT INTO cohorts (organization_id, name, slug, email_domain, settings) VALUES (${org.rows[0]!.id}::uuid, 'Turma LG', ${slug}, 'lg.edu.br',
      ${JSON.stringify({ lider_emails: [`al@lg.edu.br`] })}::jsonb) RETURNING id`)
  cohort = coh.rows[0]!.id
  await runWithCohort(cohort, async () => {
    const one = async (q: ReturnType<typeof sql>) => (await c.db.execute<{ id: string }>(q)).rows[0]!.id
    studentId = await one(sql`INSERT INTO students (codigo, nome, nome_normalizado) VALUES ('L1', 'ALUNA LG', 'aluna lg') RETURNING id`)
    const admin = await c.users.insert({ email: `adm@lg.edu.br`, googleSub: null, name: 'Adm', avatarUrl: null, role: 'admin', studentId: null })
    const student = await c.users.insert({ email: `al@lg.edu.br`, googleSub: null, name: 'Aluna LG', avatarUrl: null, role: 'lider', studentId })
    adminId = admin.id
    studentUserId = student.id
    await c.db.execute(sql`UPDATE students SET linked_user_id = ${student.id}::uuid, linked_at = NOW() WHERE id = ${studentId}::uuid`)
    await c.db.insert(userPasswords).values([admin, student].map((u) => ({ userId: u.id, passwordHash: 'segredo-hash' })))
    await c.db.execute(sql`INSERT INTO comments (target_type, target_id, user_id, body) VALUES ('task', 'x', ${student.id}::uuid, 'comentário meu')`)
    await c.db.execute(sql`INSERT INTO events (type, title, starts_at, visibility, owner_user_id, created_by) VALUES ('pessoal', 'Dentista', NOW(), 'pessoal', ${student.id}::uuid, ${student.id}::uuid)`)
    adminToken = await c.sessions.create(admin.id)
    studentToken = await c.sessions.create(student.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const req = (method: 'GET' | 'POST', url: string, token?: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { host }, cookies: token ? { [SESSION_COOKIE]: token } : {} })
const inCohort = <T>(fn: () => Promise<T>) => runWithCohort(cohort, fn)

describe('baixar meus dados', () => {
  it('arquivo com os dados da pessoa e sem segredos', async () => {
    expect((await req('GET', '/account/export')).statusCode).toBe(401)
    const res = await req('GET', '/account/export', studentToken)
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-disposition']).toMatch(/attachment; filename="meus-dados-/)
    const data = res.json() as Record<string, unknown> & { conta: { email: string }; comentarios: unknown[]; matricula: { codigo: string } }
    expect(data.conta.email).toBe('al@lg.edu.br')
    expect(data.matricula.codigo).toBe('L1')
    expect(data.comentarios).toHaveLength(1)
    expect(res.body).not.toContain('segredo-hash')
    expect(res.body).not.toMatch(/token_hash|calendar_token/)
  })
})

describe('excluir minha conta', () => {
  it('pede confirmação', async () => {
    expect((await req('POST', '/account/delete', studentToken, { confirmation: 'sim' })).statusCode).toBe(400)
  })

  it('único admin não exclui a conta', async () => {
    expect((await req('POST', '/account/delete', adminToken, { confirmation: 'EXCLUIR' })).statusCode).toBe(409)
  })

  it('apaga e anonimiza; a sessão deixa de valer', async () => {
    const res = await req('POST', '/account/delete', studentToken, { confirmation: 'excluir' })
    expect(res.statusCode).toBe(200)
    expect((await req('GET', '/account/export', studentToken)).statusCode).toBe(401)
    await inCohort(async () => {
      const u = (await c.db.execute<{ email: string; name: string; deleted_at: string | null }>(sql`SELECT email, name, deleted_at FROM users WHERE id = ${studentUserId}::uuid`)).rows[0]!
      expect(u.name).toBe('Conta excluída')
      expect(u.email).not.toContain('lg.edu.br')
      expect(u.deleted_at).not.toBeNull()
      const com = (await c.db.execute<{ body: string }>(sql`SELECT body FROM comments WHERE user_id = ${studentUserId}::uuid`)).rows[0]!
      expect(com.body).toBe('')
      const ev = (await c.db.execute(sql`SELECT 1 FROM events WHERE created_by = ${studentUserId}::uuid`)).rows
      expect(ev).toHaveLength(0)
      const st = (await c.db.execute<{ linked_user_id: string | null }>(sql`SELECT linked_user_id FROM students WHERE id = ${studentId}::uuid`)).rows[0]!
      expect(st.linked_user_id).toBeNull()
      const pw = (await c.db.execute(sql`SELECT 1 FROM user_passwords WHERE user_id = ${studentUserId}::uuid`)).rows
      expect(pw).toHaveLength(0)
      const settings = (await c.db.execute<{ settings: { lider_emails: string[] } }>(sql`SELECT settings FROM cohorts WHERE id = ${cohort}::uuid`)).rows[0]!.settings
      expect(settings.lider_emails).toEqual([])
    })
  })
})

describe('registro de ações', () => {
  it('admin vê as ações, com quem fez e o resultado', async () => {
    expect((await req('POST', `/admin/users/revoke-sessions?id=${adminId}`, adminToken, {})).statusCode).toBeLessThan(500)
    const res = await req('POST', '/admin/audit/list', adminToken, {})
    expect(res.statusCode).toBe(200)
    const items = (res.json() as { items: Array<{ action: string; actor_name: string; ok: boolean }> }).items
    expect(items.some((i) => i.action === 'POST /account/delete' && i.actor_name === 'Conta excluída' && i.ok)).toBe(true)
    expect(items.some((i) => i.action === 'POST /admin/users/revoke-sessions')).toBe(true)
    expect(items.some((i) => i.action === 'POST /account/delete' && !i.ok)).toBe(true)
  })
})
