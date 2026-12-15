import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app'
import { userPasswords } from '../../src/db/schema'
import { runWithCohort } from '../../src/lib/tenant-context'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import { testContainer } from './helpers'

// Montar a turma pelo site (spec 0024), numa turma nova e isolada.
const c = testContainer()
const app = await buildApp(c)
const tag = Date.now().toString(36)
const slug = `mt-${tag}`
const host = `${slug}.memorymed.cloud`
let cohort = ''
let leaderToken = ''
let studentToken = ''

beforeAll(async () => {
  const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org MT', ${slug}) RETURNING id`)
  const coh = await c.db.execute<{ id: string }>(sql`
    INSERT INTO cohorts (organization_id, name, slug, email_domain) VALUES (${org.rows[0]!.id}::uuid, 'Turma MT', ${slug}, 'mt.edu.br') RETURNING id`)
  cohort = coh.rows[0]!.id
  await runWithCohort(cohort, async () => {
    const term = await c.db.execute<{ id: string }>(sql`
      INSERT INTO terms (label, period_number, starts_on, is_current) VALUES ('2027/1', 1, '2027-02-15', true) RETURNING id`)
    const t = term.rows[0]!.id
    const root = await c.db.execute<{ id: string }>(sql`
      INSERT INTO class_groups (term_id, code, name, kind) VALUES (${t}::uuid, 'P1', 'Turma MT', 'periodo') RETURNING id`)
    const a = await c.db.execute<{ id: string }>(sql`
      INSERT INTO class_groups (term_id, parent_id, code, name, kind) VALUES (${t}::uuid, ${root.rows[0]!.id}::uuid, 'A', 'Turma A', 'turma') RETURNING id`)
    await c.db.execute(sql`
      INSERT INTO class_groups (term_id, parent_id, code, name, kind) VALUES (${t}::uuid, ${a.rows[0]!.id}::uuid, 'A1', 'Subturma A1', 'subturma')`)
    const leader = await c.users.insert({ email: `lider@mt.edu.br`, googleSub: null, name: 'Líder', avatarUrl: null, role: 'lider', studentId: null })
    const st = await c.db.execute<{ id: string }>(sql`
      INSERT INTO students (codigo, nome, nome_normalizado) VALUES ('X1', 'ALUNO X', 'aluno x') RETURNING id`)
    const student = await c.users.insert({ email: `aluno@mt.edu.br`, googleSub: null, name: 'Aluno', avatarUrl: null, role: 'aluno', studentId: st.rows[0]!.id })
    await c.db.insert(userPasswords).values([leader, student].map((u) => ({ userId: u.id, passwordHash: 'x' })))
    leaderToken = await c.sessions.create(leader.id)
    studentToken = await c.sessions.create(student.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const post = (url: string, payload: object, token = leaderToken) =>
  app.inject({ method: 'POST', url, payload, headers: { host }, cookies: { [SESSION_COOKIE]: token } })
const inCohort = <T>(fn: () => Promise<T>) => runWithCohort(cohort, fn)
const n = async (q: ReturnType<typeof sql>) => Number((await c.db.execute<{ n: string }>(q)).rows[0]?.n)

describe('disciplinas pelo site', () => {
  it('liderança cria, edita e exclui; fica só na turma dela', async () => {
    const created = await post('/disciplines/create', { code: 'anat1', name: 'Anatomia Humana' })
    expect(created.statusCode).toBe(200)
    const { id } = created.json() as { id: string }
    expect((await post('/disciplines/create', { code: 'ANAT1', name: 'Outra' })).statusCode).toBe(409)
    expect((await post(`/disciplines/update?id=${id}`, { code: 'ANAT1', name: 'Anatomia I', short_name: 'Anato' })).statusCode).toBe(200)
    const row = await inCohort(async () => (await c.db.execute<{ short_name: string; color: string }>(sql`SELECT short_name, color FROM disciplines WHERE id = ${id}::uuid`)).rows[0])
    expect(row).toMatchObject({ short_name: 'Anato', color: '#B4532A' })
    expect(await n(sql`SELECT count(*) n FROM disciplines WHERE code = 'ANAT1'`)).toBe(0) // turma 1 não vê
    expect((await post(`/disciplines/delete?id=${id}`, {})).statusCode).toBe(200)
    expect(await inCohort(() => n(sql`SELECT count(*) n FROM disciplines WHERE code = 'ANAT1' AND deleted_at IS NULL`))).toBe(0)
  })

  it('aluno não mexe em disciplinas nem importa', async () => {
    expect((await post('/disciplines/create', { code: 'X', name: 'X' }, studentToken)).statusCode).toBe(403)
    expect((await post('/students/import/preview', { text: 'codigo,nome\n1,A' }, studentToken)).statusCode).toBe(403)
  })
})

describe('importar alunos pelo site', () => {
  const sheet = 'Matrícula;Nome;Turma;Subturma\n100;Ana Souza;A;A1\n101;Bruno Lima;A;\nX1;Aluno X Atualizado;A;A1'

  it('a prévia mostra novos, atualizações e não grava', async () => {
    const res = await post('/students/import/preview', { text: sheet })
    expect(res.json()).toMatchObject({ summary: { novos: 2, atualizar: 1, erros: 0 } })
    expect(await inCohort(() => n(sql`SELECT count(*) n FROM students`))).toBe(1)
  })

  it('planilha com erro não grava nada', async () => {
    const bad = `${sheet}\n102;Caio;Z;`
    const prev = (await post('/students/import/preview', { text: bad })).json() as { rows: Array<{ action: string; problems: string[] }> }
    expect(prev.rows[3]).toMatchObject({ action: 'erro', problems: ['turma não existe'] })
    expect((await post('/students/import/apply', { text: bad })).statusCode).toBe(400)
    expect(await inCohort(() => n(sql`SELECT count(*) n FROM students`))).toBe(1)
  })

  it('aplicar cria, atualiza e liga às subturmas da turma', async () => {
    expect((await post('/students/import/apply', { text: sheet })).json()).toEqual({ created: 2, updated: 1 })
    const groups = await inCohort(async () =>
      (await c.db.execute<{ codigo: string; codes: string }>(sql`
        SELECT s.codigo, string_agg(g.code, ',' ORDER BY g.code) AS codes FROM students s
        JOIN student_groups sg ON sg.student_id = s.id AND sg.deleted_at IS NULL
        JOIN class_groups g ON g.id = sg.group_id
        GROUP BY s.codigo ORDER BY s.codigo`)).rows,
    )
    expect(groups).toEqual([
      { codigo: '100', codes: 'A,A1' },
      { codigo: '101', codes: 'A' },
      { codigo: 'X1', codes: 'A,A1' },
    ])
    expect(await inCohort(() => n(sql`SELECT count(*) n FROM students WHERE nome = 'Aluno X Atualizado'`))).toBe(1)
    expect(await n(sql`SELECT count(*) n FROM students WHERE codigo IN ('100', '101')`)).toBe(0)
  })
})
