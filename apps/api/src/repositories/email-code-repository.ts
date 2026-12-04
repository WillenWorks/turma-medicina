import { and, desc, eq, gt, gte, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { emailLoginCodes } from '../db/schema'
import type { EmailCodeRepository } from '../managers/email-login-manager'

export class DefaultEmailCodeRepository implements EmailCodeRepository {
  constructor(private readonly db: Db) {}

  async countSince(email: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(emailLoginCodes)
      .where(and(eq(emailLoginCodes.email, email), gte(emailLoginCodes.createdAt, since), isNull(emailLoginCodes.deletedAt)))
    return row?.n ?? 0
  }

  async insert(email: string, codeHash: string, expiresAt: Date): Promise<void> {
    await this.db.insert(emailLoginCodes).values({ email, codeHash, expiresAt })
  }

  async latestActive(email: string, now: Date) {
    const [row] = await this.db
      .select({ id: emailLoginCodes.id, codeHash: emailLoginCodes.codeHash, attempts: emailLoginCodes.attempts })
      .from(emailLoginCodes)
      .where(and(eq(emailLoginCodes.email, email), isNull(emailLoginCodes.consumedAt), gt(emailLoginCodes.expiresAt, now), isNull(emailLoginCodes.deletedAt)))
      .orderBy(desc(emailLoginCodes.createdAt))
      .limit(1)
    return row ?? null
  }

  async incrementAttempts(id: string): Promise<void> {
    await this.db
      .update(emailLoginCodes)
      .set({ attempts: sql`${emailLoginCodes.attempts} + 1` })
      .where(eq(emailLoginCodes.id, id))
  }

  async consume(id: string): Promise<void> {
    await this.db.update(emailLoginCodes).set({ consumedAt: new Date() }).where(eq(emailLoginCodes.id, id))
  }
}
