import { and, eq, isNull, sql } from 'drizzle-orm'
import type { Role } from '@turma/shared'
import type { Db } from '../db/client'
import { users } from '../db/schema'
import type { NewUser, UserRepository, UserRow } from './types'

function toRow(r: typeof users.$inferSelect): UserRow {
  return {
    id: r.id,
    email: r.email,
    googleSub: r.googleSub,
    name: r.name,
    avatarUrl: r.avatarUrl,
    role: r.role as Role,
    studentId: r.studentId,
    notifyEmail: r.notifyEmail,
    preferences: r.preferences,
  }
}

export class DefaultUserRepository implements UserRepository {
  constructor(private readonly db: Db) {}

  async byGoogleSub(sub: string) {
    const [r] = await this.db.select().from(users).where(and(eq(users.googleSub, sub), isNull(users.deletedAt)))
    return r ? toRow(r) : null
  }

  async byEmail(email: string) {
    const [r] = await this.db
      .select()
      .from(users)
      .where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, isNull(users.deletedAt)))
    return r ? toRow(r) : null
  }

  async byId(id: string) {
    const [r] = await this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt)))
    return r ? toRow(r) : null
  }

  async insert(user: NewUser) {
    const [r] = await this.db.insert(users).values({ ...user, lastLoginAt: new Date() }).returning()
    if (!r) {
      throw new Error('insert users não retornou linha')
    }
    return toRow(r)
  }

  async update(id: string, patch: Partial<NewUser> & { lastLoginAt?: Date }) {
    const [r] = await this.db.update(users).set(patch).where(eq(users.id, id)).returning()
    if (!r) {
      throw new Error(`usuário ${id} não encontrado`)
    }
    return toRow(r)
  }

  async setPreferences(id: string, preferences: Record<string, unknown>): Promise<void> {
    await this.db.update(users).set({ preferences }).where(eq(users.id, id))
  }

  async setCalendarTokenHash(id: string, hash: string): Promise<void> {
    await this.db.update(users).set({ calendarTokenHash: hash }).where(eq(users.id, id))
  }

  async byCalendarTokenHash(hash: string) {
    const [r] = await this.db.select().from(users).where(and(eq(users.calendarTokenHash, hash), isNull(users.deletedAt)))
    return r ? toRow(r) : null
  }
}
