import { isAdmin } from '@turma/shared'
import { AppError } from '../lib/errors'
import type { DefaultAccountRepository } from '../repositories/account-repository'
import type { CohortRow, DefaultCohortRepository } from '../repositories/cohort-repository'
import type { UserRow } from '../repositories/types'
import { parseSettings } from '../lib/cohort-policy'

export const DELETE_CONFIRMATION = 'EXCLUIR'

/** Direitos do titular (spec 0029): baixar meus dados e excluir minha conta. */
export class AccountManager {
  constructor(
    private readonly repo: DefaultAccountRepository,
    private readonly cohorts: Pick<DefaultCohortRepository, 'patchSettings'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async export(user: UserRow) {
    return {
      gerado_em: this.now().toISOString(),
      aviso: 'Dados guardados pelo site da turma sobre esta conta. Senhas e códigos de acesso não saem neste arquivo.',
      ...(await this.repo.export(user.id, user.email, user.studentId)),
    }
  }

  async delete(user: UserRow, confirmation: string, cohort: CohortRow | null): Promise<{ ok: true }> {
    if (confirmation.trim().toUpperCase() !== DELETE_CONFIRMATION) {
      throw new AppError('VALIDATION', `Digite ${DELETE_CONFIRMATION} para confirmar.`)
    }
    if (isAdmin(user.role) && (await this.repo.otherAdmins(user.id)) === 0) {
      throw new AppError('CONFLICT', 'Você é o único admin da turma. Passe o papel de admin para outra pessoa antes de excluir a conta.')
    }
    await this.repo.delete(user.id, user.email, user.studentId)
    // Quem saiu não ganha papel de novo se voltar com o mesmo e-mail.
    if (cohort) {
      const s = parseSettings(cohort.settings)
      const mail = user.email.toLowerCase()
      const patch: Record<string, unknown> = {}
      for (const key of ['admin_emails', 'lider_emails', 'vice_lider_emails'] as const) {
        if (s[key].includes(mail)) patch[key] = s[key].filter((e) => e !== mail)
      }
      if (Object.keys(patch).length) await this.cohorts.patchSettings(cohort.id, patch)
    }
    return { ok: true }
  }
}
