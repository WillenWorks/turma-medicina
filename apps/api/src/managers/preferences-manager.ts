import { mergePreferences, resolvePreferences, type Preferences } from '@turma/shared'
import type { PreferencesRequest } from '@turma/shared/schemas'
import type { UserRow } from '../repositories/types'
import type { DefaultUserRepository } from '../repositories/user-repository'

export class PreferencesManager {
  constructor(private readonly users: DefaultUserRepository) {}

  /** Grava só o que veio no pedido; o resto das preferências continua como estava. */
  async update(user: UserRow, input: PreferencesRequest): Promise<{ preferences: Preferences }> {
    const fresh = (await this.users.byId(user.id)) ?? user
    const stored = fresh.preferences ?? {}
    const merged = mergePreferences(stored, input)
    if (Object.keys(input).length > 0) {
      await this.users.setPreferences(user.id, merged)
    }
    return { preferences: resolvePreferences(merged) }
  }
}
