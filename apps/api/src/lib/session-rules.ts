const DAY_MS = 86_400_000

/** Sessão aberta pelo código de "Esqueci a senha": só serve para criar a senha nova (spec 0017). */
export const RESET_SESSION_MS = 30 * 60_000
export const LOGIN_MAX_FAILURES = 5
export const LOGIN_LOCK_WINDOW_MS = 15 * 60_000

/** Validade conta a partir do último uso; renovar no máximo 1×/dia poupa escrita no banco a cada requisição. */
export function shouldRenewSession(expiresAt: Date, now: Date, ttlDays: number): boolean {
  return expiresAt.getTime() - now.getTime() < (ttlDays - 1) * DAY_MS
}

/** Conta por e-mail (com ou sem conta), para o bloqueio não revelar quem é cadastrado. */
export function isLoginLocked(failuresInWindow: number): boolean {
  return failuresInWindow >= LOGIN_MAX_FAILURES
}
