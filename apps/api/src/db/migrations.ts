import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import pg from 'pg'

// Funciona tanto rodando o TS (src/db) quanto o bundle de produção (dist).
const MIGRATIONS_DIR =
  [resolve(import.meta.dirname, '../../migrations'), resolve(import.meta.dirname, '../migrations')].find((dir) => existsSync(dir)) ??
  resolve(import.meta.dirname, '../../migrations')

/** Aplica, em ordem, as migrações ainda não aplicadas (cada uma numa transação). Devolve os arquivos aplicados. */
export async function runMigrations(client: pg.Client, log: (msg: string) => void = console.log): Promise<string[]> {
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`)
  const applied = new Set((await client.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version))
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()
  const done: string[] = []
  for (const file of files) {
    if (applied.has(file)) {
      continue
    }
    const sql = await readFile(resolve(MIGRATIONS_DIR, file), 'utf8')
    await client.query('BEGIN')
    try {
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [file])
      await client.query('COMMIT')
      log(`✔ ${file}`)
      done.push(file)
    } catch (err) {
      await client.query('ROLLBACK')
      throw new Error(`Falha em ${file}: ${(err as Error).message}`, { cause: err })
    }
  }
  return done
}
