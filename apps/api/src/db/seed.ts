import { loadConfig } from '../config'
import { createDb } from './client'
import { seedDatabase } from './seeding'

async function main() {
  const config = loadConfig()
  const { db, pool } = createDb(config.DATABASE_URL, config.DATABASE_SSL)
  try {
    await seedDatabase(db)
  } finally {
    await pool.end()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
