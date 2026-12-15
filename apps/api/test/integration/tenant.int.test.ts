import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import { runWithCohort } from '../../src/lib/tenant-context'
import { TURMA_1_ID } from '../../src/lib/tenant-rules'
import type { UserRow } from '../../src/repositories/types'
import { makeUser, testContainer } from './helpers'

// Isolamento por turma (spec 0022, fase 2b): a turma B nunca enxerga nem altera dado da turma 1 e vice-versa.
const c = testContainer()
const app = await buildApp(c)
let cohortB = ''
let userA: UserRow
let userB = ''
const emailB = `pessoa.b.${Date.now()}@unifacvest.edu.br`

const count = async (table: string) =>
  Number((await c.db.execute<{ n: string }>(sql`SELECT count(*) AS n FROM ${sql.identifier(table)}`)).rows[0]?.n)

beforeAll(async () => {
  const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org B', 'org-b') RETURNING id`)
  const coh = await c.db.execute<{ id: string }>(sql`
    INSERT INTO cohorts (organization_id, name, slug) VALUES (${org.rows[0]!.id}::uuid, 'Turma B', 'tb') RETURNING id`)
  cohortB = coh.rows[0]!.id
  userA = await makeUser(c)
  userB = await runWithCohort(cohortB, async () => {
    await c.db.execute(sql`INSERT INTO students (codigo, nome, nome_normalizado) VALUES ('B-1', 'PESSOA B', 'pessoa b')`)
    const u = await c.users.insert({ email: emailB, googleSub: null, name: 'Pessoa B', avatarUrl: null, role: 'aluno', studentId: null })
    return u.id
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

describe('isolamento por turma (RLS)', () => {
  it('gravação sem cohort_id vai para a turma do contexto', async () => {
    const row = await runWithCohort(cohortB, () => c.users.byId(userB))
    expect(row?.cohortId).toBe(cohortB)
    expect(userA.cohortId).toBe(TURMA_1_ID)
  })

  it('cada turma só enxerga as próprias linhas', async () => {
    expect(await c.users.byId(userB)).toBeNull()
    expect(await c.users.byEmail(emailB)).toBeNull()
    expect(await c.students.byCodigo('B-1')).toBeNull()
    await runWithCohort(cohortB, async () => {
      expect(await c.users.byId(userA.id)).toBeNull()
      expect(await c.users.byEmail(userA.email)).toBeNull()
      expect(await count('terms')).toBe(0)
      expect(await count('disciplines')).toBe(0)
      expect(await count('students')).toBe(1)
    })
    expect(await count('terms')).toBeGreaterThan(0)
  })

  it('não altera nem grava dado de outra turma', async () => {
    await runWithCohort(cohortB, async () => {
      const upd = await c.db.execute(sql`UPDATE users SET name = 'invadido' WHERE id = ${userA.id}::uuid`)
      expect(upd.rowCount).toBe(0)
      // 42501 = violou a política de RLS (não é outro erro qualquer).
      await expect(c.db.execute(sql`INSERT INTO rooms (cohort_id, name) VALUES (${TURMA_1_ID}::uuid, 'sala invasora')`)).rejects.toMatchObject({
        cause: { code: '42501' },
      })
    })
    expect((await c.users.byId(userA.id))?.name).toBe(userA.name)
  })

  it('sem turma no contexto (e sem padrão) não vê nem grava nada', async () => {
    const bare = testContainer()
    bare.pool.tenant = { rlsRole: 'turma_rls', fallbackCohortId: null }
    try {
      expect(Number((await bare.db.execute<{ n: string }>(sql`SELECT count(*) AS n FROM users`)).rows[0]?.n)).toBe(0)
      await expect(bare.db.execute(sql`INSERT INTO rooms (name) VALUES ('sala sem turma')`)).rejects.toMatchObject({ cause: { code: '42501' } })
    } finally {
      await bare.pool.end()
    }
  })
})

describe('turma pelo endereço', () => {
  const me = (host: string, token: string) =>
    app.inject({ method: 'GET', url: '/auth/me', headers: { host }, cookies: { [SESSION_COOKIE]: token } })

  it('a sessão só vale no endereço da turma da conta', async () => {
    const tokenA = await c.sessions.create(userA.id)
    expect((await me('t1.memorymed.cloud', tokenA)).statusCode).toBe(200)
    expect((await me('tb.memorymed.cloud', tokenA)).statusCode).toBe(401)
    const tokenB = await runWithCohort(cohortB, () => c.sessions.create(userB))
    expect((await me('tb.memorymed.cloud', tokenB)).statusCode).toBe(200)
    expect((await me('t1.memorymed.cloud', tokenB)).statusCode).toBe(401)
  })

  it('dev, localhost e IP usam a turma padrão; turma inexistente dá 404', async () => {
    expect((await app.inject({ method: 'GET', url: '/health', headers: { host: '127.0.0.1:3402' } })).statusCode).toBe(200)
    expect((await app.inject({ method: 'GET', url: '/auth/options', headers: { host: 'dev.memorymed.cloud' } })).statusCode).toBe(200)
    expect((await app.inject({ method: 'GET', url: '/auth/options', headers: { host: 'nao-existe.memorymed.cloud' } })).statusCode).toBe(404)
  })
})
