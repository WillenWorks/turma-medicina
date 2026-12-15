import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, lt, max, ne, or, sql } from 'drizzle-orm'
import { STUDENT_STATUS_ACTIVE } from '@turma/shared'
import type { Db } from '../db/client'
import {
  classGroups,
  disciplines,
  studentGroups,
  students,
  studyGroupMembers,
  studyGroups,
  terms,
  termsAcceptances,
  users,
  wallAttachments,
  wallMemberStates,
  wallPosts,
  wallReports,
} from '../db/schema'
import type { Space, SpaceType } from '../lib/wall-rules'

const WALL_KINDS = ['turma', 'subturma', 'divisao']

export type WallPostRow = Awaited<ReturnType<DefaultWallRepository['posts']>>[number]
export type StudyGroupRow = NonNullable<Awaited<ReturnType<DefaultWallRepository['studyGroup']>>>

/** Mural dos grupos (spec 0018): espaços, membros, postagens, denúncias, estado por pessoa e aceite do termo. */
export class DefaultWallRepository {
  constructor(private readonly db: Db) {}

  // ---- Espaços ----

  /** Turmas/subturmas/divisões do período atual de que o aluno é membro direto. */
  classSpacesOfStudent(studentId: string) {
    return this.db
      .select({ id: classGroups.id, name: classGroups.name, kind: classGroups.kind, disciplineName: disciplines.shortName })
      .from(studentGroups)
      .innerJoin(classGroups, and(eq(classGroups.id, studentGroups.groupId), isNull(classGroups.deletedAt)))
      .innerJoin(terms, and(eq(terms.id, classGroups.termId), eq(terms.isCurrent, true)))
      .leftJoin(disciplines, eq(disciplines.id, classGroups.disciplineId))
      .where(and(eq(studentGroups.studentId, studentId), isNull(studentGroups.deletedAt), inArray(classGroups.kind, WALL_KINDS)))
      .orderBy(asc(classGroups.sortOrder), asc(classGroups.name))
  }

  async classGroup(id: string) {
    const [row] = await this.db
      .select({ id: classGroups.id, name: classGroups.name, kind: classGroups.kind, termId: classGroups.termId, disciplineName: disciplines.shortName })
      .from(classGroups)
      .leftJoin(disciplines, eq(disciplines.id, classGroups.disciplineId))
      .where(and(eq(classGroups.id, id), isNull(classGroups.deletedAt)))
    return row ?? null
  }

  classGroupMembers(groupId: string) {
    return this.db
      .select({ studentId: students.id, nome: students.nome })
      .from(studentGroups)
      .innerJoin(students, and(eq(students.id, studentGroups.studentId), isNull(students.deletedAt)))
      .where(and(eq(studentGroups.groupId, groupId), isNull(studentGroups.deletedAt)))
      .orderBy(asc(students.nome))
  }

  studyGroupsOfStudent(studentId: string) {
    return this.db
      .select({
        id: studyGroups.id,
        name: studyGroups.name,
        disciplineId: studyGroups.disciplineId,
        disciplineName: disciplines.shortName,
        startsOn: studyGroups.startsOn,
        endsOn: studyGroups.endsOn,
        closedAt: studyGroups.closedAt,
        idleWarnedAt: studyGroups.idleWarnedAt,
        createdAt: studyGroups.createdAt,
        createdBy: studyGroups.createdBy,
      })
      .from(studyGroupMembers)
      .innerJoin(studyGroups, and(eq(studyGroups.id, studyGroupMembers.studyGroupId), isNull(studyGroups.deletedAt)))
      .leftJoin(disciplines, eq(disciplines.id, studyGroups.disciplineId))
      .where(and(eq(studyGroupMembers.studentId, studentId), isNull(studyGroupMembers.deletedAt)))
      .orderBy(desc(studyGroups.createdAt))
  }

  async studyGroup(id: string) {
    const [row] = await this.db
      .select({
        id: studyGroups.id,
        name: studyGroups.name,
        disciplineId: studyGroups.disciplineId,
        disciplineName: disciplines.shortName,
        startsOn: studyGroups.startsOn,
        endsOn: studyGroups.endsOn,
        closedAt: studyGroups.closedAt,
        idleWarnedAt: studyGroups.idleWarnedAt,
        createdAt: studyGroups.createdAt,
        createdBy: studyGroups.createdBy,
        createdByName: users.name,
      })
      .from(studyGroups)
      .leftJoin(disciplines, eq(disciplines.id, studyGroups.disciplineId))
      .leftJoin(users, eq(users.id, studyGroups.createdBy))
      .where(and(eq(studyGroups.id, id), isNull(studyGroups.deletedAt)))
    return row ?? null
  }

  /** Grupos de estudo ainda não apagados (para encerrar, avisar e excluir de vez). */
  allStudyGroups() {
    return this.db
      .select({
        id: studyGroups.id,
        name: studyGroups.name,
        endsOn: studyGroups.endsOn,
        closedAt: studyGroups.closedAt,
        idleWarnedAt: studyGroups.idleWarnedAt,
        createdAt: studyGroups.createdAt,
      })
      .from(studyGroups)
      .where(isNull(studyGroups.deletedAt))
  }

  studyGroupMembers(id: string) {
    return this.db
      .select({ studentId: students.id, nome: students.nome })
      .from(studyGroupMembers)
      .innerJoin(students, and(eq(students.id, studyGroupMembers.studentId), isNull(students.deletedAt)))
      .where(and(eq(studyGroupMembers.studyGroupId, id), isNull(studyGroupMembers.deletedAt)))
      .orderBy(asc(students.nome))
  }

  async memberCounts(space: SpaceType, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map()
    const rows =
      space === 'group'
        ? await this.db
            .select({ id: studentGroups.groupId, n: count() })
            .from(studentGroups)
            .where(and(inArray(studentGroups.groupId, ids), isNull(studentGroups.deletedAt)))
            .groupBy(studentGroups.groupId)
        : await this.db
            .select({ id: studyGroupMembers.studyGroupId, n: count() })
            .from(studyGroupMembers)
            .where(and(inArray(studyGroupMembers.studyGroupId, ids), isNull(studyGroupMembers.deletedAt)))
            .groupBy(studyGroupMembers.studyGroupId)
    return new Map(rows.map((r) => [r.id, Number(r.n)]))
  }

  async isMember(space: Space, studentId: string): Promise<boolean> {
    const [row] =
      space.type === 'group'
        ? await this.db
            .select({ id: studentGroups.id })
            .from(studentGroups)
            .innerJoin(classGroups, and(eq(classGroups.id, studentGroups.groupId), isNull(classGroups.deletedAt), inArray(classGroups.kind, WALL_KINDS)))
            .where(and(eq(studentGroups.groupId, space.id), eq(studentGroups.studentId, studentId), isNull(studentGroups.deletedAt)))
        : await this.db
            .select({ id: studyGroupMembers.id })
            .from(studyGroupMembers)
            .innerJoin(studyGroups, and(eq(studyGroups.id, studyGroupMembers.studyGroupId), isNull(studyGroups.deletedAt)))
            .where(and(eq(studyGroupMembers.studyGroupId, space.id), eq(studyGroupMembers.studentId, studentId), isNull(studyGroupMembers.deletedAt)))
    return Boolean(row)
  }

  /** Colegas ativos (para montar grupo de estudo/divisão). */
  activeStudents() {
    return this.db
      .select({ studentId: students.id, nome: students.nome })
      .from(students)
      .where(and(eq(students.situacao, STUDENT_STATUS_ACTIVE), isNull(students.deletedAt)))
      .orderBy(asc(students.nome))
  }

  async activeStudentIds(ids: string[]): Promise<string[]> {
    if (ids.length === 0) return []
    const rows = await this.db
      .select({ id: students.id })
      .from(students)
      .where(and(inArray(students.id, ids), eq(students.situacao, STUDENT_STATUS_ACTIVE), isNull(students.deletedAt)))
    return rows.map((r) => r.id)
  }

  // ---- Grupos de estudo ----

  async createStudyGroup(input: { name: string; disciplineId: string | null; startsOn: string; endsOn: string | null; createdBy: string; studentIds: string[] }) {
    return this.db.transaction(async (tx) => {
      const [group] = await tx
        .insert(studyGroups)
        .values({ name: input.name, disciplineId: input.disciplineId, startsOn: input.startsOn, endsOn: input.endsOn, createdBy: input.createdBy })
        .returning({ id: studyGroups.id })
      if (!group) throw new Error('insert study_groups não retornou linha')
      await tx.insert(studyGroupMembers).values(input.studentIds.map((studentId) => ({ studyGroupId: group.id, studentId, addedBy: input.createdBy })))
      return group.id
    })
  }

  async addStudyGroupMembers(id: string, studentIds: string[], addedBy: string): Promise<string[]> {
    if (studentIds.length === 0) return []
    const rows = await this.db
      .insert(studyGroupMembers)
      .values(studentIds.map((studentId) => ({ studyGroupId: id, studentId, addedBy })))
      .onConflictDoNothing({ target: [studyGroupMembers.studyGroupId, studyGroupMembers.studentId], where: sql`${studyGroupMembers.deletedAt} IS NULL` })
      .returning({ studentId: studyGroupMembers.studentId })
    return rows.map((r) => r.studentId)
  }

  async removeStudyGroupMember(id: string, studentId: string): Promise<void> {
    await this.db
      .update(studyGroupMembers)
      .set({ deletedAt: new Date() })
      .where(and(eq(studyGroupMembers.studyGroupId, id), eq(studyGroupMembers.studentId, studentId), isNull(studyGroupMembers.deletedAt)))
  }

  async updateStudyGroup(id: string, patch: { name?: string; endsOn?: string | null; closedAt?: Date | null; idleWarnedAt?: Date }) {
    await this.db.update(studyGroups).set(patch).where(eq(studyGroups.id, id))
  }

  // ---- Postagens ----

  posts(space: Space) {
    return this.db
      .select({
        id: wallPosts.id,
        parentId: wallPosts.parentId,
        userId: wallPosts.userId,
        authorName: users.name,
        body: wallPosts.body,
        pinnedAt: wallPosts.pinnedAt,
        editedAt: wallPosts.editedAt,
        hiddenAt: wallPosts.hiddenAt,
        createdAt: wallPosts.createdAt,
      })
      .from(wallPosts)
      .innerJoin(users, eq(users.id, wallPosts.userId))
      .where(and(eq(wallPosts.spaceType, space.type), eq(wallPosts.spaceId, space.id), isNull(wallPosts.deletedAt)))
      .orderBy(asc(wallPosts.createdAt))
  }

  async post(id: string) {
    const [row] = await this.db.select().from(wallPosts).where(and(eq(wallPosts.id, id), isNull(wallPosts.deletedAt)))
    return row ?? null
  }

  async insertPost(input: { space: Space; parentId: string | null; userId: string; body: string }): Promise<string> {
    const [row] = await this.db
      .insert(wallPosts)
      .values({ spaceType: input.space.type, spaceId: input.space.id, parentId: input.parentId, userId: input.userId, body: input.body })
      .returning({ id: wallPosts.id })
    if (!row) throw new Error('insert wall_posts não retornou linha')
    return row.id
  }

  async updatePostBody(id: string, body: string): Promise<void> {
    await this.db.update(wallPosts).set({ body, editedAt: new Date() }).where(eq(wallPosts.id, id))
  }

  /** Apagar uma postagem apaga as respostas dela junto. */
  async softDeletePost(id: string, deletedBy: string): Promise<void> {
    await this.db
      .update(wallPosts)
      .set({ deletedAt: new Date(), deletedBy })
      .where(and(or(eq(wallPosts.id, id), eq(wallPosts.parentId, id)), isNull(wallPosts.deletedAt)))
  }

  async setPinned(id: string, pinned: boolean): Promise<void> {
    await this.db.update(wallPosts).set({ pinnedAt: pinned ? new Date() : null }).where(eq(wallPosts.id, id))
  }

  async pinnedCount(space: Space): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(wallPosts)
      .where(and(eq(wallPosts.spaceType, space.type), eq(wallPosts.spaceId, space.id), isNotNull(wallPosts.pinnedAt), isNull(wallPosts.deletedAt)))
    return Number(row?.n ?? 0)
  }

  async setHidden(id: string, hidden: boolean): Promise<void> {
    await this.db.update(wallPosts).set({ hiddenAt: hidden ? new Date() : null }).where(eq(wallPosts.id, id))
  }

  async postsSince(userId: string, since: Date): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(wallPosts)
      .where(and(eq(wallPosts.userId, userId), gt(wallPosts.createdAt, since)))
    return Number(row?.n ?? 0)
  }

  /** Última postagem por espaço. */
  async lastPostAt(type: SpaceType, ids: string[]): Promise<Map<string, Date>> {
    if (ids.length === 0) return new Map()
    const rows = await this.db
      .select({ id: wallPosts.spaceId, at: max(wallPosts.createdAt) })
      .from(wallPosts)
      .where(and(eq(wallPosts.spaceType, type), inArray(wallPosts.spaceId, ids), isNull(wallPosts.deletedAt)))
      .groupBy(wallPosts.spaceId)
    return new Map(rows.flatMap((r) => (r.at ? [[r.id, r.at] as const] : [])))
  }

  /** Postagens de outras pessoas depois do "lido até" de cada espaço. */
  async unreadCounts(userId: string, type: SpaceType, ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map()
    const rows = await this.db
      .select({ id: wallPosts.spaceId, n: count() })
      .from(wallPosts)
      .leftJoin(
        wallMemberStates,
        and(
          eq(wallMemberStates.userId, userId),
          eq(wallMemberStates.spaceType, wallPosts.spaceType),
          eq(wallMemberStates.spaceId, wallPosts.spaceId),
          isNull(wallMemberStates.deletedAt),
        ),
      )
      .where(
        and(
          eq(wallPosts.spaceType, type),
          inArray(wallPosts.spaceId, ids),
          isNull(wallPosts.deletedAt),
          ne(wallPosts.userId, userId),
          or(isNull(wallMemberStates.lastReadAt), gt(wallPosts.createdAt, wallMemberStates.lastReadAt)),
        ),
      )
      .groupBy(wallPosts.spaceId)
    return new Map(rows.map((r) => [r.id, Number(r.n)]))
  }

  // ---- Estado por pessoa (silenciar, lido até) ----

  async states(userId: string): Promise<Map<string, { muted: boolean }>> {
    const rows = await this.db
      .select({ type: wallMemberStates.spaceType, id: wallMemberStates.spaceId, muted: wallMemberStates.muted })
      .from(wallMemberStates)
      .where(and(eq(wallMemberStates.userId, userId), isNull(wallMemberStates.deletedAt)))
    return new Map(rows.map((r) => [`${r.type}:${r.id}`, { muted: r.muted }]))
  }

  async saveState(userId: string, space: Space, patch: { muted?: boolean; lastReadAt?: Date }): Promise<void> {
    await this.db
      .insert(wallMemberStates)
      .values({ userId, spaceType: space.type, spaceId: space.id, muted: patch.muted ?? false, lastReadAt: patch.lastReadAt ?? null })
      .onConflictDoUpdate({
        target: [wallMemberStates.userId, wallMemberStates.spaceType, wallMemberStates.spaceId],
        targetWhere: sql`${wallMemberStates.deletedAt} IS NULL`,
        set: patch,
      })
  }

  /** Quem silenciou este mural (não recebe aviso de postagem nova). */
  async mutedUserIds(space: Space): Promise<Set<string>> {
    const rows = await this.db
      .select({ userId: wallMemberStates.userId })
      .from(wallMemberStates)
      .where(
        and(eq(wallMemberStates.spaceType, space.type), eq(wallMemberStates.spaceId, space.id), eq(wallMemberStates.muted, true), isNull(wallMemberStates.deletedAt)),
      )
    return new Set(rows.map((r) => r.userId))
  }

  async userIdsOfStudents(studentIds: string[]): Promise<{ userId: string; studentId: string }[]> {
    if (studentIds.length === 0) return []
    const rows = await this.db
      .select({ userId: users.id, studentId: users.studentId })
      .from(users)
      .where(and(inArray(users.studentId, studentIds), isNull(users.deletedAt)))
    return rows.flatMap((r) => (r.studentId ? [{ userId: r.userId, studentId: r.studentId }] : []))
  }

  async userIdsOfStudentsByUser(userIds: string[]): Promise<{ userId: string; studentId: string }[]> {
    if (userIds.length === 0) return []
    const rows = await this.db
      .select({ userId: users.id, studentId: users.studentId })
      .from(users)
      .where(and(inArray(users.id, userIds), isNull(users.deletedAt)))
    return rows.flatMap((r) => (r.studentId ? [{ userId: r.userId, studentId: r.studentId }] : []))
  }

  // ---- Denúncias ----

  async insertReport(input: { postId: string; reporterId: string; reason: string; note: string | null }): Promise<boolean> {
    const rows = await this.db
      .insert(wallReports)
      .values(input)
      .onConflictDoNothing({ target: [wallReports.postId, wallReports.reporterId], where: sql`${wallReports.deletedAt} IS NULL` })
      .returning({ id: wallReports.id })
    return rows.length > 0
  }

  async reportedPostIds(reporterId: string, postIds: string[]): Promise<Set<string>> {
    if (postIds.length === 0) return new Set()
    const rows = await this.db
      .select({ postId: wallReports.postId })
      .from(wallReports)
      .where(and(eq(wallReports.reporterId, reporterId), inArray(wallReports.postId, postIds), isNull(wallReports.deletedAt)))
    return new Set(rows.map((r) => r.postId))
  }

  /** Fila da liderança: denúncias em aberto (só o item denunciado, nada mais do mural). */
  openReports() {
    return this.db
      .select({
        id: wallReports.id,
        postId: wallReports.postId,
        reason: wallReports.reason,
        note: wallReports.note,
        createdAt: wallReports.createdAt,
        body: wallPosts.body,
        authorId: wallPosts.userId,
        authorName: users.name,
        spaceType: wallPosts.spaceType,
        spaceId: wallPosts.spaceId,
      })
      .from(wallReports)
      .innerJoin(wallPosts, and(eq(wallPosts.id, wallReports.postId), isNull(wallPosts.deletedAt)))
      .innerJoin(users, eq(users.id, wallPosts.userId))
      .where(and(isNull(wallReports.resolvedAt), isNull(wallReports.deletedAt)))
      .orderBy(asc(wallReports.createdAt))
  }

  async reportById(id: string) {
    const [row] = await this.db.select().from(wallReports).where(and(eq(wallReports.id, id), isNull(wallReports.deletedAt)))
    return row ?? null
  }

  async resolveReports(postId: string, resolution: 'restaurado' | 'removido', resolvedBy: string): Promise<void> {
    await this.db
      .update(wallReports)
      .set({ resolvedAt: new Date(), resolvedBy, resolution })
      .where(and(eq(wallReports.postId, postId), isNull(wallReports.resolvedAt), isNull(wallReports.deletedAt)))
  }

  async spaceName(space: Space): Promise<string> {
    if (space.type === 'group') return (await this.classGroup(space.id))?.name ?? 'Turma'
    return (await this.studyGroup(space.id))?.name ?? 'Grupo de estudo'
  }

  // ---- Termo de uso ----

  async acceptedTerms(userId: string, version: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: termsAcceptances.id })
      .from(termsAcceptances)
      .where(and(eq(termsAcceptances.userId, userId), eq(termsAcceptances.version, version), isNull(termsAcceptances.deletedAt)))
    return Boolean(row)
  }

  async acceptTerms(userId: string, version: string): Promise<void> {
    await this.db
      .insert(termsAcceptances)
      .values({ userId, version })
      .onConflictDoNothing({ target: [termsAcceptances.userId, termsAcceptances.version], where: sql`${termsAcceptances.deletedAt} IS NULL` })
  }

  // ---- Exclusão definitiva (LGPD) — DELETE de verdade, de propósito ----

  /** Postagens apagadas/removidas antes de `before` (e as denúncias delas). */
  /** Exclui de vez as postagens apagadas antes de `before` (com denúncias e anexos). Devolve os arquivos a remover. */
  async purgeDeletedPosts(before: Date): Promise<{ count: number; paths: string[] }> {
    return this.db.transaction(async (tx) => {
      const gone = await tx
        .delete(wallPosts)
        .where(and(isNotNull(wallPosts.deletedAt), lt(wallPosts.deletedAt, before)))
        .returning({ id: wallPosts.id })
      const ids = gone.map((g) => g.id)
      let paths: string[] = []
      if (ids.length) {
        await tx.delete(wallReports).where(inArray(wallReports.postId, ids))
        paths = (await tx.delete(wallAttachments).where(inArray(wallAttachments.postId, ids)).returning({ path: wallAttachments.storagePath })).map((r) => r.path)
      }
      return { count: ids.length, paths }
    })
  }

  /** Apaga tudo de um espaço: postagens, denúncias e estados (e o grupo de estudo com os membros). */
  async purgeSpace(space: Space): Promise<string[]> {
    return this.db.transaction(async (tx) => {
      const files = await tx
        .delete(wallAttachments)
        .where(and(eq(wallAttachments.spaceType, space.type), eq(wallAttachments.spaceId, space.id)))
        .returning({ path: wallAttachments.storagePath })
      const posts = await tx
        .delete(wallPosts)
        .where(and(eq(wallPosts.spaceType, space.type), eq(wallPosts.spaceId, space.id)))
        .returning({ id: wallPosts.id })
      if (posts.length) await tx.delete(wallReports).where(inArray(wallReports.postId, posts.map((p) => p.id)))
      await tx.delete(wallMemberStates).where(and(eq(wallMemberStates.spaceType, space.type), eq(wallMemberStates.spaceId, space.id)))
      if (space.type === 'study') {
        await tx.delete(studyGroupMembers).where(eq(studyGroupMembers.studyGroupId, space.id))
        await tx.delete(studyGroups).where(eq(studyGroups.id, space.id))
      }
      return files.map((f) => f.path)
    })
  }

  // ---- Anexos (spec 0031) ----

  async insertAttachment(input: { space: Space; userId: string; storagePath: string; fileName: string; mimeType: string; sizeBytes: number }): Promise<string> {
    const [row] = await this.db
      .insert(wallAttachments)
      .values({
        spaceType: input.space.type,
        spaceId: input.space.id,
        userId: input.userId,
        storagePath: input.storagePath,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
      })
      .returning({ id: wallAttachments.id })
    if (!row) throw new Error('insert wall_attachments não retornou linha')
    return row.id
  }

  attachmentsByIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([])
    return this.db.select().from(wallAttachments).where(and(inArray(wallAttachments.id, ids), isNull(wallAttachments.deletedAt)))
  }

  async linkAttachments(ids: string[], postId: string): Promise<void> {
    if (!ids.length) return
    await this.db.update(wallAttachments).set({ postId }).where(and(inArray(wallAttachments.id, ids), isNull(wallAttachments.postId)))
  }

  attachmentsOfPosts(postIds: string[]) {
    if (!postIds.length) return Promise.resolve([])
    return this.db
      .select()
      .from(wallAttachments)
      .where(and(inArray(wallAttachments.postId, postIds), isNull(wallAttachments.deletedAt)))
      .orderBy(asc(wallAttachments.createdAt))
  }

  async attachmentsUsage(): Promise<number> {
    const [row] = await this.db.select({ total: sql<string>`COALESCE(SUM(${wallAttachments.sizeBytes}), 0)` }).from(wallAttachments).where(isNull(wallAttachments.deletedAt))
    return Number(row?.total ?? 0)
  }

  /** Enviados e nunca publicados, mais antigos que `before`: apaga as linhas e devolve os arquivos. */
  async purgePendingAttachments(before: Date): Promise<string[]> {
    const rows = await this.db
      .delete(wallAttachments)
      .where(and(isNull(wallAttachments.postId), lt(wallAttachments.createdAt, before)))
      .returning({ path: wallAttachments.storagePath })
    return rows.map((r) => r.path)
  }

  /** Turmas/divisões de períodos que terminaram antes de `before` e ainda têm postagens. */
  async classSpacesOfTermsEndedBefore(before: string): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ id: wallPosts.spaceId })
      .from(wallPosts)
      .innerJoin(classGroups, eq(classGroups.id, wallPosts.spaceId))
      .innerJoin(terms, eq(terms.id, classGroups.termId))
      .where(and(eq(wallPosts.spaceType, 'group'), isNotNull(terms.endsOn), lt(terms.endsOn, before)))
    return rows.map((r) => r.id)
  }
}
