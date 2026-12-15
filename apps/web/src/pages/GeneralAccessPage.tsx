import { useQuery } from '@tanstack/react-query'
import { LogIn } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useRefreshMe } from '../auth/useMe'
import { PasswordField } from '../components/PasswordField'
import { api } from '../lib/api'
import { LoginPage } from './LoginPage'

interface AccessStatus {
  enabled: boolean
  configured: boolean
  login: string | null
}

/**
 * Plataforma de testes: acesso geral (ex.: AdminMed) no lugar da senha do nginx e do login por e-mail.
 * Sem acesso geral (t1, dev, endereço de uma turma), mostra a tela de entrada de sempre.
 */
export function LoginGate() {
  const q = useQuery({
    queryKey: ['general-access'],
    queryFn: () => api.get<AccessStatus>('/platform/access/status'),
    retry: false,
    staleTime: Infinity,
  })
  if (q.isLoading) return null
  if (!q.data?.enabled) return <LoginPage />
  return <GeneralAccessPage status={q.data} onConfigured={() => void q.refetch()} />
}

function GeneralAccessPage({ status }: { status: AccessStatus; onConfigured: () => void }) {
  const refresh = useRefreshMe()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const login = status.login ?? 'AdminMed'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError(null)
    try {
      if (status.configured) {
        await api.post('/platform/access/login', { login: form.get('login'), password: form.get('password') })
      } else {
        if (form.get('password') !== form.get('confirm')) throw new Error('As duas senhas não são iguais.')
        await api.post('/platform/access/setup', { token: form.get('token'), password: form.get('password') })
      }
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-emerald-900 px-4 py-8">
      <div className="card w-full max-w-md p-6">
        <h1 className="text-center text-3xl">MemoryMed</h1>
        <p className="mt-1 text-center text-ink-muted">Plataforma de testes (dados fictícios)</p>
        <form onSubmit={submit} className="mt-6">
          {!status.configured && (
            <p className="mb-4 rounded-lg bg-gold-100 p-3 text-sm">
              Primeiro acesso: defina a senha geral dos testes. Ela vale para todos que testam a plataforma.
            </p>
          )}
          <label className="label" htmlFor="login">Usuário</label>
          <input id="login" name="login" required autoComplete="username" className="field" defaultValue={login} readOnly={!status.configured} />
          {!status.configured && (
            <div className="mt-4">
              <label className="label" htmlFor="token">Código de configuração</label>
              <input id="token" name="token" required autoComplete="off" spellCheck={false} className="field" />
            </div>
          )}
          <div className="mt-4">
            <PasswordField
              id="password"
              name="password"
              label={status.configured ? 'Senha geral' : 'Nova senha geral'}
              autoComplete={status.configured ? 'current-password' : 'new-password'}
            />
          </div>
          {!status.configured && (
            <div className="mt-4">
              <PasswordField id="confirm" name="confirm" label="Repita a senha" autoComplete="new-password" />
            </div>
          )}
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
            <LogIn size={18} aria-hidden /> {busy ? 'Entrando…' : status.configured ? 'Entrar' : 'Definir senha e entrar'}
          </button>
        </form>
        <p className="mt-4 text-center text-sm">
          <a href="/criar-turma" className="underline">Pedir uma turma (líder)</a>
        </p>
      </div>
    </div>
  )
}
