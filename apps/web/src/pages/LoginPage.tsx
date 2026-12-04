import { GoogleLogin } from '@react-oauth/google'
import { ArrowLeft, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useRefreshMe } from '../auth/useMe'
import { Brasao } from '../components/Brasao'
import { api } from '../lib/api'

const DOMAIN = 'unifacvest.edu.br'
const GOOGLE_ENABLED = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN_ENABLED === 'true'

/** Aceita só o começo ("willen.leolatto.aluno") e completa o domínio. */
const completeEmail = (value: string) => {
  const v = value.trim().toLowerCase()
  return v.includes('@') ? v : `${v}@${DOMAIN}`
}

export function LoginPage() {
  const refresh = useRefreshMe()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.')
    } finally {
      setBusy(false)
    }
  }

  function requestCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = completeEmail(String(new FormData(e.currentTarget).get('email')))
    void run(async () => {
      await api.post('/auth/email/request', { email })
      setSentTo(email)
    })
  }

  function verifyCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\D/g, '')
    void run(async () => {
      await api.post('/auth/email/verify', { email: sentTo, code })
      await refresh()
    })
  }

  function devSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      await api.post('/auth/dev-login', { email: form.get('email'), name: form.get('name') })
      await refresh()
    })
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-emerald-900 bg-[radial-gradient(ellipse_at_top,_#14705a_0%,_#0b3b30_55%,_#072a22_100%)] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-gold-500/40 bg-ivory px-6 pt-6 pb-8 shadow-2xl">
        <div className="text-center">
          <Brasao size={150} className="mx-auto -mt-2" />
          <h1 className="mt-3 text-3xl">Medicina 2026–2032</h1>
          <p className="mt-1 text-ink-muted">Agenda, turmas e materiais da turma Unifacvest.</p>
        </div>

        {sentTo ? (
          <form onSubmit={verifyCode} className="mt-6">
            <p className="text-sm">
              Enviamos um código de 6 números para <strong className="break-all text-emerald-800">{sentTo}</strong>. Veja também a caixa de spam.
            </p>
            <label className="label mt-4" htmlFor="code">Código</label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              autoFocus
              className="field text-center text-2xl font-bold tracking-[0.5em]"
              aria-describedby={error ? 'login-error' : undefined}
            />
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              {busy ? 'Conferindo…' : 'Entrar'}
            </button>
            <div className="mt-3 flex justify-between">
              <button type="button" onClick={() => setSentTo(null)} className="btn-ghost -ml-4 text-sm">
                <ArrowLeft size={16} aria-hidden /> Outro e-mail
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.post('/auth/email/request', { email: sentTo }))}
                className="btn-ghost -mr-4 text-sm"
              >
                Reenviar código
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={requestCode} className="mt-6">
            <label className="label" htmlFor="email">E-mail institucional</label>
            <div className="flex items-stretch overflow-hidden rounded-lg border border-line bg-white focus-within:border-teal-500">
              <input
                id="email"
                name="email"
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                className="min-h-11 min-w-0 flex-1 px-3 outline-none"
                placeholder="nome.sobrenome.aluno"
              />
              <span className="flex items-center bg-parchment px-2 text-sm text-ink-muted">@{DOMAIN}</span>
            </div>
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              <Mail size={18} aria-hidden /> {busy ? 'Enviando…' : 'Receber código por e-mail'}
            </button>
          </form>
        )}

        {error && (
          <p id="login-error" role="alert" className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}

        {GOOGLE_ENABLED && !sentTo && (
          <div className="mt-5 flex flex-col items-center gap-2 border-t border-line pt-4">
            <p className="text-xs text-ink-muted">ou</p>
            <GoogleLogin
              onSuccess={(r) => {
                if (r.credential) void run(async () => {
                  await api.post('/auth/google', { credential: r.credential })
                  await refresh()
                })
              }}
              onError={() => setError('O Google não concluiu o login. Tente de novo.')}
              hosted_domain={DOMAIN}
              text="signin_with"
              shape="pill"
            />
          </div>
        )}

        {DEV_LOGIN && (
          <form onSubmit={devSubmit} className="mt-6 border-t border-line pt-4 text-left">
            <p className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">Modo desenvolvimento</p>
            <label className="label" htmlFor="dev-email">E-mail</label>
            <input id="dev-email" name="email" type="email" required className="field" defaultValue="teste@unifacvest.edu.br" />
            <label className="label mt-2" htmlFor="dev-name">Nome (como no Google)</label>
            <input id="dev-name" name="name" required className="field" placeholder="Ex.: Ana Arruda" />
            <button type="submit" disabled={busy} className="btn-ghost mt-3 w-full border border-line">
              Entrar sem Google
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
