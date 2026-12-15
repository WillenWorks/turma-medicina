import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { cohortInvites } from '../db/schema'

export interface InviteRow {
  id: string
  label: string
  expiresAt: Date
  maxUses: number
  uses: number
  revokedAt: Date | null
  createdAt: Date
}

const COLUMNS = {
  id: cohortInvites.id,
  label: cohortInvites.label,
  expiresAt: cohortInvites.expiresAt,
  maxUses: cohortInvites.maxUses,
  uses: cohortInvites.uses,
  revokedAt: cohortInvites.revokedAt,
  createdAt: cohortInvites.createdAt,
}

/** Convites da turma da requisição (RLS: um convite só vale no endereço da própria turma). */
export class DefaultInviteRepository {
  constructor(private readonly db: Db) {}

  async insert(v: { tokenHash: string; label: string; createdBy: string; expiresAt: Date; maxUses: number }): Promise<string> {
    const [r] = await this.db.insert(cohortInvites).values(v).returning({ id: cohortInvites.id })
    if (!r) throw new Error('convite não criado')
    return r.id
  }

  list(): Promise<InviteRow[]> {
    return this.db.select(COLUMNS).from(cohortInvites).where(isNull(cohortInvites.deletedAt)).orderBy(desc(cohortInvites.createdAt)).limit(50)
  }

  async byTokenHash(hash: string): Promise<InviteRow | null> {
    const [r] = await this.db.select(COLUMNS).from(cohortInvites).where(and(eq(cohortInvites.tokenHash, hash), isNull(cohortInvites.deletedAt)))
    return r ?? null
  }

  async revoke(id: string): Promise<boolean> {
    const r = await this.db
      .update(cohortInvites)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(cohortInvites.id, id), isNull(cohortInvites.revokedAt), isNull(cohortInvites.deletedAt)))
      .returning({ id: cohortInvites.id })
    return r.length > 0
  }

  async countUse(id: string): Promise<void> {
    await this.db.update(cohortInvites).set({ uses: sql`${cohortInvites.uses} + 1` }).where(eq(cohortInvites.id, id))
  }
}
