import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema'

// Supabase usa certificado próprio; a conexão continua criptografada.
export const sslOption = (enabled: boolean) => (enabled ? { rejectUnauthorized: false } : undefined)

export function createDb(databaseUrl: string, ssl = false) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 10, ssl: sslOption(ssl) })
  return { db: drizzle(pool, { schema }), pool }
}

export type Db = ReturnType<typeof createDb>['db']
