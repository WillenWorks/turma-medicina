import { sql } from 'drizzle-orm'
import { APP_TIMEZONE, localDateInZone } from '@turma/shared'
import type { Db } from '../db/client'

/**
 * Uso diário (spec 0030): grava uma linha por conta por dia na primeira requisição do dia.
 * O conjunto em memória evita ir ao banco a cada requisição; a chave única do banco garante uma linha só.
 */
export class ActivityRecorder {
  private seen = new Set<string>()
  private seenDay = ''

  constructor(
    private readonly db: Db,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async record(userId: string): Promise<void> {
    const day = localDateInZone(this.now(), APP_TIMEZONE)
    if (day !== this.seenDay) {
      this.seen = new Set()
      this.seenDay = day
    }
    const key = `${userId}:${day}`
    if (this.seen.has(key)) return
    this.seen.add(key)
    try {
      await this.db.execute(sql`INSERT INTO user_activity_days (user_id, day) VALUES (${userId}::uuid, ${day}::date) ON CONFLICT DO NOTHING`)
    } catch (err) {
      this.seen.delete(key)
      throw err
    }
  }
}
