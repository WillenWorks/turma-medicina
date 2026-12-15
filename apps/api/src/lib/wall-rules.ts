import { addDays, APP_TIMEZONE, localToUtc, type GroupKind } from '@turma/shared'

const DAY_MS = 86_400_000
const SPACE = /^([gs]):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/** Grupo sem data de fim encerra depois de tanto tempo sem postagens (spec 0018). */
export const STUDY_GROUP_IDLE_DAYS = 60
export const STUDY_GROUP_IDLE_WARNING_DAYS = 7
/** LGPD: apagado/removido some de vez em 30 dias; grupo encerrado, 6 meses depois do fim. */
export const WALL_DELETED_PURGE_DAYS = 30
export const WALL_ENDED_PURGE_DAYS = 183
export const WALL_MAX_PINNED = 3
export const STUDY_GROUP_MAX_MEMBERS = 60

export type SpaceType = 'group' | 'study'
export interface Space {
  type: SpaceType
  id: string
}

export function parseSpace(raw: string): Space | null {
  const m = raw.match(SPACE)
  if (!m?.[1] || !m[2]) return null
  return { type: m[1].toLowerCase() === 'g' ? 'group' : 'study', id: m[2].toLowerCase() }
}

export const formatSpace = (s: Space) => `${s.type === 'group' ? 'g' : 's'}:${s.id}`

const WALL_KINDS: readonly GroupKind[] = ['turma', 'subturma', 'divisao']
export const isWallGroupKind = (kind: string) => (WALL_KINDS as readonly string[]).includes(kind)

interface StudyGroupTimes {
  createdAt: Date
  closedAt: Date | null
  endsOn: string | null
}

/** Quando o grupo acaba (ou acabou). Sem data: 60 dias após a última atividade. */
export function studyGroupEnd(g: StudyGroupTimes, lastPostAt: Date | null, now: Date): { ended: boolean; endedAt: Date | null } {
  if (g.closedAt) return { ended: true, endedAt: g.closedAt }
  if (g.endsOn) {
    const endedAt = localToUtc(addDays(g.endsOn, 1), '00:00', APP_TIMEZONE)
    return { ended: now >= endedAt, endedAt }
  }
  const lastActivity = lastPostAt && lastPostAt > g.createdAt ? lastPostAt : g.createdAt
  const endedAt = new Date(lastActivity.getTime() + STUDY_GROUP_IDLE_DAYS * DAY_MS)
  return { ended: now >= endedAt, endedAt }
}

export function studyGroupIdleWarningDue(g: StudyGroupTimes & { idleWarnedAt: Date | null }, lastPostAt: Date | null, now: Date): boolean {
  if (g.closedAt || g.endsOn) return false
  const { ended, endedAt } = studyGroupEnd(g, lastPostAt, now)
  if (ended || !endedAt) return false
  const lastActivity = lastPostAt && lastPostAt > g.createdAt ? lastPostAt : g.createdAt
  const alreadyWarned = g.idleWarnedAt !== null && g.idleWarnedAt > lastActivity
  return !alreadyWarned && endedAt.getTime() - now.getTime() <= STUDY_GROUP_IDLE_WARNING_DAYS * DAY_MS
}

export function purgeDue(kind: 'deleted' | 'ended', since: Date, now: Date): boolean {
  const days = kind === 'deleted' ? WALL_DELETED_PURGE_DAYS : WALL_ENDED_PURGE_DAYS
  return now.getTime() - since.getTime() >= days * DAY_MS
}

export const canPin = (pinnedCount: number) => pinnedCount < WALL_MAX_PINNED

/** Postagem denunciada fica oculta para revisão; a autora continua vendo o próprio texto. */
export function visiblePostBody(post: { userId: string; body: string; hiddenAt: Date | null }, viewerId: string): string | null {
  return post.hiddenAt && post.userId !== viewerId ? null : post.body
}

// ---- Anexos (spec 0031) ----

/** Espaço total dos anexos do mural (disco da VPS), separado da cota de Materiais. */
export const WALL_ATTACHMENTS_QUOTA_BYTES = 2 * 1024 * 1024 * 1024
/** Enviado e não publicado: apagado (linha e arquivo) depois de 1 dia. */
export const WALL_PENDING_ATTACHMENT_HOURS = 24
/** Validade do link assinado que vai na leitura do mural. */
export const WALL_ATTACHMENT_LINK_SECONDS = 2 * 3600

/**
 * Anexos que podem entrar numa postagem: todos enviados pela própria pessoa, para o mesmo mural, ainda não usados.
 * Devolve a mensagem de erro (ou null se tudo certo).
 */
export function attachmentProblem(
  requested: string[],
  found: { id: string; userId: string; spaceType: string; spaceId: string; postId: string | null }[],
  userId: string,
  space: Space,
): string | null {
  const ids = new Set(requested)
  if (ids.size !== requested.length) return 'Anexo repetido.'
  for (const id of ids) {
    const a = found.find((f) => f.id === id)
    if (!a || a.userId !== userId || a.spaceType !== space.type || a.spaceId !== space.id) return 'Anexo não encontrado. Envie o arquivo de novo.'
    if (a.postId) return 'Este anexo já foi publicado.'
  }
  return null
}

/** Anexos de uma postagem oculta para revisão só aparecem para quem postou (como o texto). */
export function visibleAttachments<T>(post: { userId: string; hiddenAt: Date | null }, viewerId: string, list: T[]): T[] {
  return post.hiddenAt && post.userId !== viewerId ? [] : list
}
