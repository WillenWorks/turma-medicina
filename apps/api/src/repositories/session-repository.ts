import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt, isNull, ne } from 'drizzle-orm'
import type { Db } from '../db/client'
import { sessions } from '../db/schema'
import { RESET_SESSION_MS } from '../lib/session-rules'
import type { SessionInfo, SessionRepository } from './types'

const TOKEN_BYTES = 32
const DAY_MS = 86_400_000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export class DefaultSessionRepository implements SessionRepository {
  constructor(
    private readonly db: Db,
    private readonly ttlDays: number,
  ) {}

  private fullExpiry() {
    return new Date(Date.now() + this.ttlDays * DAY_MS)
  }

  async create(userId: string, userAgent?: string, options?: { restricted?: boolean }): Promise<string> {
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    const restricted = options?.restricted ?? false
    await this.db.insert(sessions).values({
      userId,
      tokenHash: hashToken(token),
      expiresAt: restricted ? new Date(Date.now() + RESET_SESSION_MS) : this.fullExpiry(),
      userAgent: userAgent?.slice(0, 300) ?? null,
      requiresPassword: restricted,
    })
    return token
  }

  async lookup(token: string): Promise<SessionInfo | null> {
    const [r] = await this.db
      .select({ id: sessions.id, userId: sessions.userId, expiresAt: sessions.expiresAt, requiresPassword: sessions.requiresPassword })
      .from(sessions)
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date()), isNull(sessions.deletedAt)))
    return r ?? null
  }

  async renew(id: string): Promise<void> {
    await this.db.update(sessions).set({ expiresAt: this.fullExpiry() }).where(and(eq(sessions.id, id), isNull(sessions.deletedAt)))
  }

  /** Senha criada na sessão restrita: vira sessão normal. */
  async unrestrict(id: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ requiresPassword: false, expiresAt: this.fullExpiry() })
      .where(and(eq(sessions.id, id), isNull(sessions.deletedAt)))
  }

  async revokeOthers(userId: string, keepId: string): Promise<number> {
    const rows = await this.db
      .update(sessions)
      .set({ deletedAt: new Date() })
      .where(and(eq(sessions.userId, userId), ne(sessions.id, keepId), isNull(sessions.deletedAt), gt(sessions.expiresAt, new Date())))
      .returning({ id: sessions.id })
    return rows.length
  }

  async revoke(token: string): Promise<void> {
    await this.db
      .update(sessions)
      .set({ deletedAt: new Date() })
      .where(and(eq(sessions.tokenHash, hashToken(token)), isNull(sessions.deletedAt)))
  }
}
