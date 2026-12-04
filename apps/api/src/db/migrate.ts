import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import pg from 'pg'
import { loadConfig } from '../config'
import { sslOption } from './client'

// Funciona tanto rodando o TS (src/db) quanto o bundle de produção (dist).
const MIGRATIONS_DIR =
  [resolve(import.meta.dirname, '../../migrations'), resolve(import.meta.dirname, '../migrations')].find((dir) => existsSync(dir)) ??
  resolve(import.meta.dirname, '../../migrations')

async function main() {
  const { DATABASE_URL, DATABASE_SSL } = loadConfig()
  const client = new pg.Client({ connectionString: DATABASE_URL, ssl: sslOption(DATABASE_SSL) })
  await client.connect()
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    const applied = new Set(
      (await client.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map((r) => r.version),
    )
    const files = (await readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort()
    let count = 0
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
        console.log(`✔ ${file}`)
        count++
      } catch (err) {
        await client.query('ROLLBACK')
        throw new Error(`Falha em ${file}: ${(err as Error).message}`, { cause: err })
      }
    }
    console.log(count ? `${count} migração(ões) aplicada(s).` : 'Banco já está atualizado.')
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
