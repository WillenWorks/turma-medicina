import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { inject } from 'vitest'
import { APP_TIMEZONE, localDateInZone } from '@turma/shared'
import { buildApp } from '../../src/app'
import { loadConfig } from '../../src/config'
import { createContainer } from '../../src/container'
import { userPasswords } from '../../src/db/schema'
import { runWithCohort } from '../../src/lib/tenant-context'
import { TURMA_1_ID } from '../../src/lib/tenant-rules'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

// Painel da plataforma (spec 0030) e registro do uso diário.
const base = testContainer()
let admin: UserRow
let other: UserRow
let app: Awaited<ReturnType<typeof buildApp>>
let c: ReturnType<typeof createContainer>
const tag = Date.now().toString(36)
const PLATFORM = 'plataforma.memorymed.cloud'
const slug = `pd-${tag}`
let cohort = ''
let studentToken = ''
let studentUserId = ''

beforeAll(async () => {
  admin = await makeUser(base)
  other = await makeUser(base)
  await base.db.insert(userPasswords).values([admin, other].map((u) => ({ userId: u.id, passwordHash: 'x' })))
  c = createContainer({ ...loadConfig(), DATABASE_URL: inject('databaseUrl'), DATABASE_SSL: false, COHORT_SIGNUP_ENABLED: true, PLATFORM_ADMIN_EMAILS: [admin.email] })
  c.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: TURMA_1_ID }
  app = await buildApp(c)
  const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org PD', ${slug}) RETURNING id`)
  cohort = (await c.db.execute<{ id: string }>(sql`
    INSERT INTO cohorts (organization_id, name, slug, email_domain, status) VALUES (${org.rows[0]!.id}::uuid, 'Turma PD', ${slug}, 'pd.edu.br', 'pilot') RETURNING id`)).rows[0]!.id
  await runWithCohort(cohort, async () => {
    const ids: string[] = []
    for (let i = 0; i < 4; i++) {
      ids.push((await c.db.execute<{ id: string }>(sql`INSERT INTO students (codigo, nome, nome_normalizado) VALUES (${`P${i}`}, ${`ALUNO ${i}`}, ${`aluno ${i}`}) RETURNING id`)).rows[0]!.id)
    }
    const st = await c.users.insert({ email: `a0@pd.edu.br`, googleSub: null, name: 'A0', avatarUrl: null, role: 'aluno', studentId: ids[0]! })
    studentUserId = st.id
    await c.db.execute(sql`UPDATE students SET linked_user_id = ${st.id}::uuid WHERE id = ${ids[0]!}::uuid`)
    await c.db.insert(userPasswords).values({ userId: st.id, passwordHash: 'x' })
    studentToken = await c.sessions.create(st.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
  await base.pool.end()
})

const get = (url: string, token: string, host = PLATFORM) => app.inject({ method: 'GET', url, headers: { host }, cookies: { [SESSION_COOKIE]: token } })

describe('painel da plataforma', () => {
  it('cada requisição de aluno marca o dia de uso (uma vez por dia)', async () => {
    const host = `${slug}.memorymed.cloud`
    await get('/auth/me', studentToken, host)
    await get('/auth/me', studentToken, host)
    await new Promise((r) => setTimeout(r, 100))
    const rows = await runWithCohort(cohort, async () => (await c.db.execute(sql`SELECT day FROM user_activity_days WHERE user_id = ${studentUserId}::uuid`)).rows)
    expect(rows).toHaveLength(1)
  })

  it('só o responsável pela plataforma vê o painel', async () => {
    const otherToken = await base.sessions.create(other.id)
    expect((await get('/platform/dashboard', otherToken)).statusCode).toBe(403)
    expect((await get('/platform/dashboard', studentToken, `${slug}.memorymed.cloud`)).statusCode).toBe(404)
  })

  it('métricas por turma e da plataforma', async () => {
    const token = await base.sessions.create(admin.id)
    const res = await get('/platform/dashboard', token)
    expect(res.statusCode).toBe(200)
    const body = res.json() as {
      today: string
      platform: { students: number }
      cohorts: Array<{ slug: string; metrics: { students: number; linked: number; weeks: Array<{ wau: number }>; funnel: { ativos7: number }; health: string } }>
    }
    expect(body.today).toBe(localDateInZone(new Date(), APP_TIMEZONE))
    const mine = body.cohorts.find((x) => x.slug === slug)!
    expect(mine.metrics).toMatchObject({ students: 4, linked: 1, funnel: { ativos7: 1 } })
    expect(mine.metrics.weeks).toHaveLength(12)
    expect(mine.metrics.weeks[11]!.wau).toBe(1)
    expect(body.platform.students).toBeGreaterThanOrEqual(4)
  })
})
