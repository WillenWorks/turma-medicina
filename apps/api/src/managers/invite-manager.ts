import { AppError } from '../lib/errors'
import { hashInviteToken, inviteExpiry, inviteState, newInviteToken, INVITE_DEFAULT_USES, type InviteState } from '../lib/invite-rules'
import { markInvited } from '../lib/tenant-context'
import type { DefaultInviteRepository } from '../repositories/invite-repository'
import type { UserRow } from '../repositories/types'

export interface InviteItem {
  id: string
  label: string
  state: InviteState
  expiresAt: string
  uses: number
  maxUses: number
  createdAt: string
}

const INVALID: Record<Exclude<InviteState, 'ativo'>, string> = {
  expirado: 'Este convite expirou. Peça um link novo à liderança da turma.',
  esgotado: 'Este convite já foi usado o número máximo de vezes. Peça um link novo à liderança.',
  revogado: 'Este convite foi cancelado pela liderança da turma.',
}

/** Convite por link (spec 0025): libera o domínio do e-mail; a matrícula continua sendo conferida. */
export class InviteManager {
  constructor(
    private readonly repo: DefaultInviteRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async create(user: UserRow, input: { label?: string; days?: number; maxUses?: number }): Promise<{ id: string; token: string }> {
    const token = newInviteToken()
    const maxUses = Math.min(Math.max(Math.trunc(input.maxUses ?? INVITE_DEFAULT_USES), 1), 1000)
    const id = await this.repo.insert({
      tokenHash: hashInviteToken(token),
      label: (input.label ?? '').trim().slice(0, 80),
      createdBy: user.id,
      expiresAt: inviteExpiry(input.days, this.now()),
      maxUses,
    })
    return { id, token }
  }

  async list(): Promise<InviteItem[]> {
    const now = this.now()
    return (await this.repo.list()).map((r) => ({
      id: r.id,
      label: r.label,
      state: inviteState(r, now),
      expiresAt: r.expiresAt.toISOString(),
      uses: r.uses,
      maxUses: r.maxUses,
      createdAt: r.createdAt.toISOString(),
    }))
  }

  async revoke(id: string): Promise<{ id: string }> {
    if (!(await this.repo.revoke(id))) throw new AppError('NOT_FOUND', 'Convite não encontrado ou já cancelado.')
    return { id }
  }

  /** Situação de um link (tela de entrada). Não revela nada além de valer ou não. */
  async check(token: string): Promise<{ valid: boolean; message: string | null }> {
    const inv = await this.repo.byTokenHash(hashInviteToken(token))
    if (!inv) return { valid: false, message: 'Convite não encontrado neste endereço. Confira o link.' }
    const state = inviteState(inv, this.now())
    return state === 'ativo' ? { valid: true, message: null } : { valid: false, message: INVALID[state] }
  }

  /** Valida o convite e marca a requisição (libera o domínio do e-mail). Devolve o id para contar o uso depois. */
  async accept(token: string | undefined): Promise<string | null> {
    if (!token) return null
    const inv = await this.repo.byTokenHash(hashInviteToken(token))
    if (!inv) throw new AppError('FORBIDDEN', 'Convite não encontrado neste endereço. Confira o link.')
    const state = inviteState(inv, this.now())
    if (state !== 'ativo') throw new AppError('FORBIDDEN', INVALID[state])
    markInvited()
    return inv.id
  }

  async countUse(id: string | null): Promise<void> {
    if (id) await this.repo.countUse(id)
  }
}
