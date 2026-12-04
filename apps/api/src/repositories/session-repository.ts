import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { sessions } from '../db/schema'
import type { SessionRepository } from './types'

const TOKEN_BYTES = 32
const DAY_MS = 86_400_000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export class DefaultSessionRepository implements SessionRepository {
  constructor(
    private readonly db: Db,
    private readonly ttlDays: number,
  ) {}

  async create(userId: string, userAgent?: string): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    await this.db.insert(sessions).values({
      userId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + this.ttlDays * DAY_MS),
      userAgent: userAgent?.slice(0, 300) ?? null,
    })
    return token
  }

  async userIdForToken(token: string): Promise<string | null> {
    const [r] = await this.db
      .select({ userId: sessions.userId })
      .from(sessions)
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), isNull(sessions.deletedAt)))
    return r?.userId ?? null
  }

  async revoke(token: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ deletedAt: new Date() })
      .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.deletedAt)))
  }
}
