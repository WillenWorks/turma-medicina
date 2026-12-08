import { and, count, eq, gte, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { loginFailures, userPasswords } from '../db/schema'
import type { LoginFailureRepository, PasswordRepository } from './types'

export class DefaultPasswordRepository implements PasswordRepository {
  constructor(private readonly db: Db) {}

  async has(userId: string): Promise<boolean> {
    return (await this.hashOf(userId)) !== null
  }

  async hashOf(userId: string): Promise<string | null> {
    const [r] = await this.db
      .select({ hash: userPasswords.passwordHash })
      .from(userPasswords)
      .where(and(eq(userPasswords.userId, userId), isNull(userPasswords.deletedAt)))
    return r?.hash ?? null
  }

  async set(userId: string, passwordHash: string): Promise<void> {
    const now = new Date()
    await this.db
      .insert(userPasswords)
      .values({ userId, passwordHash, changedAt: now })
      .onConflictDoUpdate({
        target: userPasswords.userId,
        targetWhere: sql`${userPasswords.deletedAt} IS NULL`,
        set: { passwordHash, changedAt: now },
      })
  }
}

export class DefaultLoginFailureRepository implements LoginFailureRepository {
  constructor(private readonly db: Db) {}

  async countSince(email: string, since: Date): Promise<number> {
    const [r] = await this.db
      .select({ n: count() })
      .from(loginFailures)
      .where(and(eq(loginFailures.email, email), gte(loginFailures.createdAt, since), isNull(loginFailures.deletedAt)))
    return Number(r?.n ?? 0)
  }

  async add(email: string): Promise<void> {
    await this.db.insert(loginFailures).values({ email })
  }

  async clear(email: string): Promise<void> {
    await this.db
      .update(loginFailures)
      .set({ deletedAt: new Date() })
      .where(and(eq(loginFailures.email, email), isNull(loginFailures.deletedAt)))
  }
}
