import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useMe, useRefreshMe } from '../auth/useMe'
import { Brasao } from '../components/Brasao'
import { PasswordField, PasswordHints, passwordReady } from '../components/PasswordField'
import { api } from '../lib/api'

/**
 * Portão do status `needs_password` (spec 0017): primeiro acesso, conta antiga sem senha
 * ou sessão de "Esqueci a senha". Nada do site abre antes de criar a senha.
 */
export function SetPasswordPage() {
  const { data: me } = useMe()
  const refresh = useRefreshMe()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const owner = { name: me?.user.name ?? '', email: me?.user.email ?? '' }
  const isNew = !me?.hasPassword
  const ready = passwordReady(password, confirm, owner)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!ready) {
      setError(password !== confirm ? 'As duas senhas não são iguais.' : 'A senha ainda não atende aos requisitos abaixo.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.post('/auth/password/set', { password })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar a senha.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    await api.post('/auth/logout')
    await refresh()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-parchment px-4 py-8">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center gap-3">
          <Brasao size={44} />
          <div className="min-w-0">
            <h1 className="text-2xl">{isNew ? 'Crie sua senha' : 'Crie uma senha nova'}</h1>
            <p className="truncate text-sm text-ink-muted">{me?.user.email}</p>
          </div>
        </div>
        <p className="mt-4 text-ink">
          {isNew
            ? 'Daqui em diante você entra com o e-mail institucional e esta senha — sem esperar código no e-mail.'
            : 'Ao salvar, os outros aparelhos conectados à sua conta são desconectados.'}
        </p>

        <form onSubmit={submit} className="mt-4">
          {/* Para o gerenciador de senhas saber de qual conta é a senha (o mesmo texto digitado em "Entrar"). */}
          <input type="text" name="username" autoComplete="username" value={me?.user.email.split('@')[0] ?? ''} readOnly hidden />
          <PasswordField id="new-password" name="password" label="Senha" autoComplete="new-password" value={password} onChange={setPassword} autoFocus describedBy="password-hints" />
          <div className="mt-3">
            <PasswordField id="confirm-password" name="confirm" label="Repita a senha" autoComplete="new-password" value={confirm} onChange={setConfirm} />
          </div>
          <PasswordHints id="password-hints" password={password} confirm={confirm} owner={owner} />
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
            <KeyRound size={18} aria-hidden /> {busy ? 'Salvando…' : 'Salvar senha e continuar'}
          </button>
        </form>
        <button type="button" onClick={() => void logout()} className="btn-ghost mt-2 -ml-4 text-sm">
          Sair
        </button>
      </div>
    </div>
  )
}
