import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildApp } from '../../src/app'
import { userPasswords } from '../../src/db/schema'
import { runWithCohort } from '../../src/lib/tenant-context'
import { SESSION_COOKIE } from '../../src/plugins/auth'
import { testContainer } from './helpers'

// Passagem de período (spec 0028), numa turma nova e isolada.
const c = testContainer()
const app = await buildApp(c)
const tag = Date.now().toString(36)
const slug = `pp-${tag}`
const host = `${slug}.memorymed.cloud`
let cohort = ''
let adminToken = ''
let liderToken = ''
let studentToken = ''
let termId = ''
let activeId = ''
let inactiveId = ''

beforeAll(async () => {
  const org = await c.db.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org PP', ${slug}) RETURNING id`)
  const coh = await c.db.execute<{ id: string }>(sql`
    INSERT INTO cohorts (organization_id, name, slug, email_domain) VALUES (${org.rows[0]!.id}::uuid, 'Turma PP', ${slug}, 'pp.edu.br') RETURNING id`)
  cohort = coh.rows[0]!.id
  await runWithCohort(cohort, async () => {
    const one = async <T = { id: string }>(q: ReturnType<typeof sql>) => (await c.db.execute(q)).rows[0] as T
    termId = (await one(sql`INSERT INTO terms (label, period_number, starts_on, is_current) VALUES ('1º período', 1, '2027-02-15', true) RETURNING id`)).id
    const root = (await one(sql`INSERT INTO class_groups (term_id, code, name, kind) VALUES (${termId}::uuid, 'P1', 'Turma PP', 'periodo') RETURNING id`)).id
    const a = (await one(sql`INSERT INTO class_groups (term_id, parent_id, code, name, kind, sort_order) VALUES (${termId}::uuid, ${root}::uuid, 'A', 'Turma A', 'turma', 10) RETURNING id`)).id
    const a1 = (await one(sql`INSERT INTO class_groups (term_id, parent_id, code, name, kind, sort_order) VALUES (${termId}::uuid, ${a}::uuid, 'A1', 'Subturma A1', 'subturma', 20) RETURNING id`)).id
    const disc = (await one(sql`INSERT INTO disciplines (term_id, code, name, short_name, color) VALUES (${termId}::uuid, 'ING', 'Inglês', 'Inglês', '#123456') RETURNING id`)).id
    const div = (await one(sql`INSERT INTO class_groups (term_id, parent_id, code, name, kind, discipline_id) VALUES (${termId}::uuid, ${root}::uuid, 'ING-AV', 'Inglês Avançado', 'divisao', ${disc}::uuid) RETURNING id`)).id
    const prof = (await one(sql`INSERT INTO professors (name) VALUES ('Prof PP') RETURNING id`)).id
    await c.db.execute(sql`INSERT INTO discipline_professors (discipline_id, professor_id) VALUES (${disc}::uuid, ${prof}::uuid)`)
    activeId = (await one(sql`INSERT INTO students (codigo, nome, nome_normalizado) VALUES ('S1', 'ALUNA ATIVA', 'aluna ativa') RETURNING id`)).id
    inactiveId = (await one(sql`INSERT INTO students (codigo, nome, nome_normalizado, situacao) VALUES ('S2', 'ALUNO TRANCADO', 'aluno trancado', 'TRANCADO') RETURNING id`)).id
    for (const g of [a1, div]) await c.db.execute(sql`INSERT INTO student_groups (student_id, group_id) VALUES (${activeId}::uuid, ${g}::uuid)`)
    await c.db.execute(sql`INSERT INTO student_groups (student_id, group_id) VALUES (${inactiveId}::uuid, ${a1}::uuid)`)
    const admin = await c.users.insert({ email: `adm@pp.edu.br`, googleSub: null, name: 'Adm', avatarUrl: null, role: 'admin', studentId: null })
    const lider = await c.users.insert({ email: `li@pp.edu.br`, googleSub: null, name: 'Li', avatarUrl: null, role: 'lider', studentId: null })
    const student = await c.users.insert({ email: `al@pp.edu.br`, googleSub: null, name: 'Al', avatarUrl: null, role: 'aluno', studentId: activeId })
    await c.db.insert(userPasswords).values([admin, lider, student].map((u) => ({ userId: u.id, passwordHash: 'x' })))
    adminToken = await c.sessions.create(admin.id)
    liderToken = await c.sessions.create(lider.id)
    studentToken = await c.sessions.create(student.id)
  })
})
afterAll(async () => {
  await app.close()
  await c.pool.end()
})

const req = (method: 'GET' | 'POST', url: string, token: string, payload?: object) =>
  app.inject({ method, url, payload, headers: { host }, cookies: { [SESSION_COOKIE]: token } })
const inCohort = <T>(fn: () => Promise<T>) => runWithCohort(cohort, fn)

describe('passagem de período', () => {
  it('só o admin vê e passa o período', async () => {
    expect((await req('GET', '/terms/overview', liderToken)).statusCode).toBe(403)
    const res = await req('GET', '/terms/overview', adminToken)
    expect(res.json()).toMatchObject({
      current: { label: '1º período', period_number: 1 },
      next: { label: '2º período', period_number: 2 },
      counts: { groups: 4, students: 1, disciplines: 1 },
    })
  })

  it('recusa data antes do período atual', async () => {
    const res = await req('POST', '/terms/advance', adminToken, { current_term_id: termId, label: '2º período', starts_on: '2027-01-01' })
    expect(res.statusCode).toBe(400)
  })

  it('cria o período novo com turmas, alunos cursando e disciplinas', async () => {
    const res = await req('POST', '/terms/advance', adminToken, { current_term_id: termId, label: '2º período', starts_on: '2027-08-01', copy_disciplines: true })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ groups: 4, students: 1, disciplines: 1 })
    const newTerm = (res.json() as { term_id: string }).term_id
    await inCohort(async () => {
      const t = (await c.db.execute<{ id: string; is_current: boolean; ends_on: string | null }>(sql`SELECT id, is_current, ends_on::text FROM terms ORDER BY period_number`)).rows
      expect(t.map((r) => r.is_current)).toEqual([false, true])
      expect(t[0]!.ends_on).toBe('2027-07-31')
      const codes = (await c.db.execute<{ code: string }>(sql`SELECT code FROM class_groups WHERE term_id = ${newTerm}::uuid ORDER BY sort_order, code`)).rows.map((r) => r.code)
      expect(codes.sort()).toEqual(['A', 'A1', 'ING-AV', 'P2'])
      const div = (await c.db.execute<{ discipline_id: string }>(sql`
        SELECT g.discipline_id FROM class_groups g JOIN disciplines d ON d.id = g.discipline_id AND d.term_id = ${newTerm}::uuid WHERE g.code = 'ING-AV' AND g.term_id = ${newTerm}::uuid`)).rows
      expect(div).toHaveLength(1)
      const members = (await c.db.execute<{ student_id: string }>(sql`
        SELECT sg.student_id FROM student_groups sg JOIN class_groups g ON g.id = sg.group_id WHERE g.term_id = ${newTerm}::uuid`)).rows
      expect(new Set(members.map((m) => m.student_id))).toEqual(new Set([activeId]))
      const profs = (await c.db.execute<{ n: number }>(sql`
        SELECT count(*)::int AS n FROM discipline_professors dp JOIN disciplines d ON d.id = dp.discipline_id WHERE d.term_id = ${newTerm}::uuid`)).rows[0]!.n
      expect(profs).toBe(1)
    })
    // O aluno passa a ver as turmas do período novo.
    const groups = (await req('GET', '/groups', studentToken)).json() as Array<{ code: string }>
    expect(groups.map((g) => g.code)).toContain('P2')
    expect(groups.map((g) => g.code)).not.toContain('P1')
  })

  it('não passa duas vezes com a mesma tela aberta', async () => {
    const res = await req('POST', '/terms/advance', adminToken, { current_term_id: termId, label: '3º período', starts_on: '2028-02-01' })
    expect(res.statusCode).toBe(409)
  })
})
