import { and, asc, eq, isNull } from 'drizzle-orm'
import type { Db } from '../db/client'
import { comments, users } from '../db/schema'

export class DefaultCommentRepository {
  constructor(private readonly db: Db) {}

  list(targetType: string, targetId: string) {
    return this.db
      .select({
        id: comments.id,
        body: comments.body,
        createdAt: comments.createdAt,
        editedAt: comments.editedAt,
        authorId: users.id,
        authorName: users.name,
        authorRole: users.role,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(eq(comments.targetType, targetType), eq(comments.targetId, targetId), isNull(comments.deletedAt)))
      .orderBy(asc(comments.createdAt))
  }

  async byId(id: string) {
    const [row] = await this.db.select().from(comments).where(and(eq(comments.id, id), isNull(comments.deletedAt)))
    return row ?? null
  }

  async insert(values: { targetType: string; targetId: string; userId: string; body: string }): Promise<string> {
    const [row] = await this.db.insert(comments).values(values).returning({ id: comments.id })
    if (!row) {
      throw new Error('insert comments não retornou linha')
    }
    return row.id
  }

  async updateBody(id: string, body: string): Promise<void> {
    await this.db.update(comments).set({ body, editedAt: new Date() }).where(eq(comments.id, id))
  }

  async softDelete(id: string, deletedBy: string): Promise<void> {
    await this.db.update(comments).set({ deletedAt: new Date(), deletedBy }).where(eq(comments.id, id))
  }
}
