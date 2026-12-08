import { mergePreferences, resolvePreferences, type Preferences } from '@turma/shared'
import type { PreferencesRequest } from '@turma/shared/schemas'
import type { DefaultNotificationRepository } from '../repositories/notification-repository'
import type { UserRow } from '../repositories/types'
import type { DefaultUserRepository } from '../repositories/user-repository'

export class PreferencesManager {
  constructor(
    private readonly users: DefaultUserRepository,
    private readonly notificationRepo: DefaultNotificationRepository,
  ) {}

  /** Grava só o que veio no pedido; o resto das preferências continua como estava. */
  async update(user: UserRow, input: PreferencesRequest): Promise<{ notifyEmail: boolean; preferences: Preferences }> {
    const { notifyEmail, ...patch } = input
    if (notifyEmail !== undefined) {
      await this.notificationRepo.setNotifyEmail(user.id, notifyEmail)
    }
    const fresh = (await this.users.byId(user.id)) ?? user
    const stored = fresh.preferences ?? {}
    const merged = mergePreferences(stored, patch)
    if (Object.keys(patch).length > 0) {
      await this.users.setPreferences(user.id, merged)
    }
    return { notifyEmail: notifyEmail ?? fresh.notifyEmail ?? true, preferences: resolvePreferences(merged) }
  }
}
