// Banco de teste do zero a cada rodada: cria, aplica TODAS as migrações e o seed (spec 0015).
import pg from 'pg'
import type { TestProject } from 'vitest/node'
import { createDb } from '../../src/db/client'
import { runMigrations } from '../../src/db/migrations'
import { seedDatabase } from '../../src/db/seeding'

export const DEFAULT_TEST_DATABASE_URL = 'postgresql://turma:turma_dev@localhost:5460/turma_medicina_test'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
    appliedMigrations: string[]
  }
}

export default async function setup(project: TestProject) {
  const url = process.env.TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL
  const name = new URL(url).pathname.slice(1)
  // Trava de segurança: este setup APAGA o banco. Só aceita nomes terminados em _test.
  if (!/^[a-z0-9_]+_test$/.test(name)) {
    throw new Error(`TEST_DATABASE_URL precisa apontar para um banco terminado em "_test" (recebido: "${name}").`)
  }
  const adminUrl = new URL(url)
  adminUrl.pathname = '/postgres'
  const admin = new pg.Client({ connectionString: adminUrl.toString() })
  try {
    await admin.connect()
  } catch (err) {
    throw new Error(`Postgres de teste indisponível em ${adminUrl.host}. Rode "npm run db:up".`, { cause: err })
  }
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`)
  await admin.query(`CREATE DATABASE ${name}`)
  await admin.end()

  const client = new pg.Client({ connectionString: url })
  await client.connect()
  const applied = await runMigrations(client, () => undefined)
  // Papel com RLS, como na VPS (deploy/db-init/02-papel-rls.sql): os testes rodam com o isolamento por turma ligado.
  await client.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'turma_rls') THEN
        CREATE ROLE turma_rls NOLOGIN NOSUPERUSER NOBYPASSRLS;
      END IF;
    END $$;
    GRANT USAGE ON SCHEMA public TO turma_rls;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO turma_rls;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO turma_rls;`)
  await client.end()

  const { db, pool } = createDb(url)
  const log = console.log
  console.log = () => undefined // o seed é falante
  try {
    await seedDatabase(db)
  } finally {
    console.log = log
    await pool.end()
  }
  project.provide('databaseUrl', url)
  project.provide('appliedMigrations', applied)
}
