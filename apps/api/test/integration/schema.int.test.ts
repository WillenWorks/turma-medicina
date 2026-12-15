import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, inject, it } from 'vitest'
import * as schema from '../../src/db/schema'
import { GLOBAL_TABLES, TENANT_TABLES, TURMA_1_ID } from '../../src/lib/tenant-rules'
import { testContainer } from './helpers'

const c = testContainer()
afterAll(() => c.pool.end())

const tables = (Object.values(schema) as unknown[]).filter((v): v is PgTable => typeof v === 'object' && v !== null && Symbol.for('drizzle:IsDrizzleTable') in v)

describe('migrações e schema', () => {
  it('aplica todas as migrações do zero', () => {
    const files = readdirSync(resolve(import.meta.dirname, '../../migrations')).filter((f) => f.endsWith('.sql')).sort()
    expect(inject('appliedMigrations')).toEqual(files)
  })

  it('toda tabela do schema public tem RLS ligado', async () => {
    const rows = await c.db.execute<{ relname: string }>(sql`
      SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity AND c.relname <> 'schema_migrations'`)
    expect(rows.rows.map((r) => r.relname)).toEqual([])
  })

  it('schema.ts espelha o banco (mesmas tabelas e colunas)', async () => {
    const rows = await c.db.execute<{ table_name: string; column_name: string }>(sql`
      SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public'`)
    const inDb = new Map<string, Set<string>>()
    for (const r of rows.rows) inDb.set(r.table_name, (inDb.get(r.table_name) ?? new Set()).add(r.column_name))
    const missing: string[] = []
    for (const t of tables) {
      const cfg = getTableConfig(t)
      const cols = inDb.get(cfg.name)
      if (!cols) {
        missing.push(`tabela ${cfg.name}`)
        continue
      }
      for (const col of cfg.columns) if (!cols.has(col.name)) missing.push(`${cfg.name}.${col.name}`)
    }
    expect(missing).toEqual([])
    expect(tables.length).toBeGreaterThan(20)
  })
})

describe('multi-tenant (spec 0022)', () => {
  it('toda tabela está classificada como da turma ou global', async () => {
    const rows = await c.db.execute<{ tablename: string }>(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
    const known = new Set<string>([...TENANT_TABLES, ...GLOBAL_TABLES])
    expect(rows.rows.map((r) => r.tablename).filter((t) => !known.has(t))).toEqual([])
  })

  it('toda tabela da turma tem cohort_id obrigatório e indexado', async () => {
    const cols = await c.db.execute<{ table_name: string; is_nullable: string }>(sql`
      SELECT table_name, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'cohort_id'`)
    const notNull = new Set(cols.rows.filter((r) => r.is_nullable === 'NO').map((r) => r.table_name))
    expect(TENANT_TABLES.filter((t) => !notNull.has(t))).toEqual([])
    const idx = await c.db.execute<{ tablename: string }>(sql`
      SELECT tablename FROM pg_indexes WHERE schemaname = 'public' AND indexdef LIKE '%(cohort_id%'`)
    const indexed = new Set(idx.rows.map((r) => r.tablename))
    expect(TENANT_TABLES.filter((t) => !indexed.has(t))).toEqual([])
    const globals = new Set<string>(GLOBAL_TABLES)
    expect([...notNull].filter((t) => globals.has(t))).toEqual([])
  })

  it('a turma 1 existe e é dona dos dados do seed', async () => {
    const [cohort] = (await c.db.execute<{ slug: string }>(sql`SELECT slug FROM cohorts WHERE id = ${TURMA_1_ID}::uuid`)).rows
    expect(cohort?.slug).toBe('t1')
    const other = await c.db.execute<{ n: number }>(sql`
      SELECT (SELECT count(*) FROM terms WHERE cohort_id <> ${TURMA_1_ID}::uuid)
           + (SELECT count(*) FROM disciplines WHERE cohort_id <> ${TURMA_1_ID}::uuid)
           + (SELECT count(*) FROM class_groups WHERE cohort_id <> ${TURMA_1_ID}::uuid) AS n`)
    expect(Number(other.rows[0]?.n)).toBe(0)
  })

  it('matrícula, período e professor só são únicos dentro da turma', async () => {
    await c.db.transaction(async (tx) => {
      const org = await tx.execute<{ id: string }>(sql`INSERT INTO organizations (name, slug) VALUES ('Org teste', 'org-teste') RETURNING id`)
      const coh = await tx.execute<{ id: string }>(sql`
        INSERT INTO cohorts (organization_id, name, slug) VALUES (${org.rows[0]!.id}::uuid, 'Turma teste', 'turma-teste') RETURNING id`)
      const other = coh.rows[0]!.id
      for (const cohort of [TURMA_1_ID, other]) {
        // Com RLS, cada turma só grava no próprio contexto.
        await tx.execute(sql`SELECT set_config('app.cohort_id', ${cohort}, true)`)
        await tx.execute(sql`INSERT INTO students (cohort_id, codigo, nome, nome_normalizado) VALUES (${cohort}::uuid, 'X-1', 'A', 'a')`)
        await tx.execute(sql`INSERT INTO terms (cohort_id, label, period_number, starts_on) VALUES (${cohort}::uuid, 'X-T', 1, '2030-01-01')`)
        await tx.execute(sql`INSERT INTO professors (cohort_id, name) VALUES (${cohort}::uuid, 'Prof. X')`)
      }
      await expect(
        tx.execute(sql`INSERT INTO students (cohort_id, codigo, nome, nome_normalizado) VALUES (${other}::uuid, 'X-1', 'B', 'b')`),
      ).rejects.toThrow()
      tx.rollback()
    }).catch((err: unknown) => {
      if (!(err instanceof Error && err.message.includes('Rollback'))) throw err
    })
  })
})
