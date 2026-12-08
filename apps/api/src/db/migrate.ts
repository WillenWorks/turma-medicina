import pg from 'pg'
import { loadConfig } from '../config'
import { sslOption } from './client'
import { runMigrations } from './migrations'

async function main() {
  const { DATABASE_URL, DATABASE_SSL } = loadConfig()
  const client = new pg.Client({ connectionString: DATABASE_URL, ssl: sslOption(DATABASE_SSL) })
  await client.connect()
  try {
    const done = await runMigrations(client)
    console.log(done.length ? `${done.length} migração(ões) aplicada(s).` : 'Banco já está atualizado.')
  } finally {
    await client.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
