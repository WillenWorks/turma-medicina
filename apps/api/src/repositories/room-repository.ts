import { and, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { rooms } from '../db/schema'

export class DefaultRoomRepository {
  constructor(private readonly db: Db) {}

  /** Salas são texto livre na interface; reaproveita a mesma sala ignorando maiúsculas. */
  async findOrCreate(name: string): Promise<string> {
    const clean = name.trim()
    const [existing] = await this.db
      .select({ id: rooms.id })
      .from(rooms)
      .where(and(sql`lower(${rooms.name}) = ${clean.toLowerCase()}`, isNull(rooms.deletedAt)))
    if (existing) {
      return existing.id
    }
    const [created] = await this.db.insert(rooms).values({ name: clean }).returning({ id: rooms.id })
    if (!created) {
      throw new Error('insert rooms não retornou linha')
    }
    return created.id
  }
}
