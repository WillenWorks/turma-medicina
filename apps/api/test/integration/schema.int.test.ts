import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, inject, it } from 'vitest'
import * as schema from '../../src/db/schema'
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
