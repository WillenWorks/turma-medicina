import { createHash, randomBytes } from 'node:crypto'

/** Convite por link (spec 0025): regras puras. */

export const INVITE_MAX_DAYS = 60
export const INVITE_DEFAULT_DAYS = 14
export const INVITE_DEFAULT_USES = 200

export type InviteState = 'ativo' | 'expirado' | 'esgotado' | 'revogado'

export function newInviteToken(): string {
  return randomBytes(18).toString('base64url')
}

export function hashInviteToken(token: string): string {
  return createHash('sha256').update(`convite:${token.trim()}`).digest('hex')
}

export function inviteState(inv: { expiresAt: Date; maxUses: number; uses: number; revokedAt: Date | null }, now: Date): InviteState {
  if (inv.revokedAt) return 'revogado'
  if (inv.expiresAt <= now) return 'expirado'
  if (inv.uses >= inv.maxUses) return 'esgotado'
  return 'ativo'
}

export function inviteExpiry(days: number | undefined, now: Date): Date {
  const d = Math.min(Math.max(Math.trunc(days ?? INVITE_DEFAULT_DAYS), 1), INVITE_MAX_DAYS)
  return new Date(now.getTime() + d * 86_400_000)
}

/** Link do convite no endereço da turma; localhost (desenvolvimento) fica em http. */
export function inviteUrl(host: string, token: string): string {
  const h = host.toLowerCase()
  const scheme = h.startsWith('localhost') || h.startsWith('127.') ? 'http' : 'https'
  return `${scheme}://${host}/?convite=${encodeURIComponent(token)}`
}
