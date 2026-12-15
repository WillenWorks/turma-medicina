import { GoogleLogin } from '@react-oauth/google'
import { ArrowLeft, LogIn, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useRefreshMe } from '../auth/useMe'
import { Brasao } from '../components/Brasao'
import { PasswordField } from '../components/PasswordField'
import { api } from '../lib/api'
import { useAuthOptions } from '../lib/cohort'
import { useInvite } from '../lib/invite'

const GOOGLE_ENABLED = Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID)
const DEV_LOGIN = import.meta.env.DEV && import.meta.env.VITE_DEV_LOGIN_ENABLED === 'true'



/** Aceita só o começo ("willen.leolatto.aluno") e completa o domínio. */
const completeEmail = (value: string, domain: string) => {
  const v = value.trim().toLowerCase()
  return v.includes('@') || !domain ? v : `${v}@${domain}`
}

type Mode = 'entrar' | 'primeiro' | 'esqueci'

const CODE_COPY: Record<Exclude<Mode, 'entrar'>, { intro: string; button: string }> = {
  primeiro: {
    intro: 'No primeiro acesso, confirmamos que o e-mail institucional é seu com um código. Depois você cria sua senha.',
    button: 'Receber código por e-mail',
  },
  esqueci: {
    intro: 'Enviamos um código para o seu e-mail institucional. Com ele você cria uma senha nova.',
    button: 'Receber código para trocar a senha',
  },
}

export function LoginPage() {
  const refresh = useRefreshMe()
  const [mode, setMode] = useState<Mode>('entrar')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const { demoLogin, cohort } = useAuthOptions()
  const invite = useInvite()
  // Com convite (spec 0025) vale e-mail de qualquer domínio: o campo pede o e-mail inteiro.
  const DOMAIN = invite.token ? '' : (cohort.emailDomain ?? '')
  const withInvite = <T extends object>(body: T) => (invite.token ? { ...body, invite: invite.token } : body)
  const [sentTo, setSentTo] = useState<string | null>(null)

  function switchTo(next: Mode) {
    setMode(next)
    setSentTo(null)
    setError(null)
  }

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

  function passwordLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      await api.post('/auth/password/login', { email: completeEmail(String(form.get('email')), DOMAIN), password: String(form.get('password')) })
      await refresh()
    })
  }

  function requestCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const email = completeEmail(String(new FormData(e.currentTarget).get('email')), DOMAIN)
    void run(async () => {
      await api.post('/auth/email/request', withInvite({ email }))
      setSentTo(email)
    })
  }

  function verifyCode(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const code = String(new FormData(e.currentTarget).get('code')).replace(/\D/g, '')
    void run(async () => {
      await api.post('/auth/email/verify', withInvite({ email: sentTo, code }))
      await refresh()
    })
  }

  function devSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    void run(async () => {
      await api.post('/auth/dev-login', withInvite({ email: form.get('email'), name: form.get('name') }))
      await refresh()
    })
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-emerald-900 bg-[radial-gradient(ellipse_at_top,_#14705a_0%,_#0b3b30_55%,_#072a22_100%)] px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-gold-500/40 bg-page px-6 pt-6 pb-8 shadow-2xl">
        <div className="text-center">
          <Brasao size={150} className="mx-auto -mt-2" />
          <h1 className="mt-3 text-3xl">{cohort.name}</h1>
          <p className="mt-1 text-ink-muted">{cohort.tagline}</p>
        </div>

        {invite.token && (
          <p className="mt-5 rounded-lg bg-gold-100 px-3 py-2 text-sm">
            Você recebeu um convite desta turma: entre com o seu e-mail (de qualquer provedor) em <strong>Primeiro acesso</strong>. Depois,
            confirme sua matrícula.
          </p>
        )}
        {invite.problem && <p className="mt-5 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">{invite.problem}</p>}

        {mode !== 'esqueci' && (
          <div role="tablist" aria-label="Como entrar" className="mt-6 grid grid-cols-2 rounded-lg bg-parchment p-1 text-sm font-semibold">
            {(['entrar', 'primeiro'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchTo(m)}
                className={`min-h-10 rounded-md ${mode === m ? 'bg-surface text-brand shadow-sm' : 'text-ink-muted hover:text-ink'}`}
              >
                {m === 'entrar' ? 'Entrar' : 'Primeiro acesso'}
              </button>
            ))}
          </div>
        )}

        {mode === 'entrar' && (
          <form onSubmit={passwordLogin} className="mt-5">
            <EmailField domain={DOMAIN} />
            <div className="mt-4">
              <PasswordField id="password" name="password" label="Senha" autoComplete="current-password" describedBy={error ? 'login-error' : undefined} />
            </div>
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              <LogIn size={18} aria-hidden /> {busy ? 'Entrando…' : 'Entrar'}
            </button>
            <button type="button" onClick={() => switchTo('esqueci')} className="btn-ghost mt-2 w-full text-sm">
              Esqueci a senha
            </button>
          </form>
        )}

        {mode !== 'entrar' && sentTo && (
          <form onSubmit={verifyCode} className="mt-6">
            <p className="text-sm">
              Enviamos um código de 6 números para <strong className="break-all text-brand">{sentTo}</strong>. Veja também a caixa de spam.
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
              {busy ? 'Conferindo…' : 'Continuar'}
            </button>
            <div className="mt-3 flex justify-between">
              <button type="button" onClick={() => setSentTo(null)} className="btn-ghost -ml-4 text-sm">
                <ArrowLeft size={16} aria-hidden /> Outro e-mail
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.post('/auth/email/request', withInvite({ email: sentTo })))}
                className="btn-ghost -mr-4 text-sm"
              >
                Reenviar código
              </button>
            </div>
          </form>
        )}

        {mode !== 'entrar' && !sentTo && (
          <form onSubmit={requestCode} className="mt-5">
            {mode === 'esqueci' && <h2 className="mb-2 text-xl">Esqueci a senha</h2>}
            <p className="mb-4 text-sm text-ink-muted">{CODE_COPY[mode].intro}</p>
            <EmailField domain={DOMAIN} />
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              <Mail size={18} aria-hidden /> {busy ? 'Enviando…' : CODE_COPY[mode].button}
            </button>
          </form>
        )}

        {mode === 'esqueci' && (
          <button type="button" onClick={() => switchTo('entrar')} className="btn-ghost mt-2 -ml-4 text-sm">
            <ArrowLeft size={16} aria-hidden /> Voltar para entrar
          </button>
        )}

        {error && (
          <p id="login-error" role="alert" className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}

        {GOOGLE_ENABLED && mode === 'entrar' && (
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

        {(DEV_LOGIN || demoLogin) && (
          <form onSubmit={devSubmit} className="mt-6 border-t border-line pt-4 text-left">
            <p className="mb-2 text-xs font-semibold tracking-wide text-ink-muted uppercase">
              {DEV_LOGIN ? 'Modo desenvolvimento' : 'Ambiente de testes (dados fictícios)'}
            </p>
            <label className="label" htmlFor="dev-email">E-mail</label>
            <input id="dev-email" name="email" type="email" required className="field" defaultValue={`teste@${cohort.emailDomain ?? 'unifacvest.edu.br'}`} />
            <label className="label mt-2" htmlFor="dev-name">Nome (como no Google)</label>
            <input id="dev-name" name="name" required className="field" placeholder="Ex.: Ana Arruda" />
            <button type="submit" disabled={busy} className="btn-ghost mt-3 w-full border border-line">
              Entrar sem Google
            </button>
          </form>
        )}
      </div>
      <p className="mt-4 text-center text-sm text-ivory/80">
        <a href="/ajuda" className="underline">Como o site funciona</a>
        <span aria-hidden> · </span>
        <a href="/privacidade" className="underline">Privacidade e termo de uso</a>
      </p>
    </div>
  )
}

/** Só o começo do e-mail; o domínio é fixo. `username` é o que o gerenciador de senhas guarda junto da senha. */
function EmailField({ domain }: { domain: string }) {
  return (
    <>
      <label className="label" htmlFor="email">{domain ? 'E-mail institucional' : 'E-mail'}</label>
      <div className="flex items-stretch overflow-hidden rounded-lg border border-line bg-surface focus-within:border-teal-500">
        <input
          id="email"
          name="email"
          required
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 bg-transparent px-3 outline-none"
          placeholder={domain ? 'nome.sobrenome.aluno' : 'seu@email.com'}
        />
        {domain && <span className="flex items-center bg-parchment px-2 text-sm text-ink-muted">@{domain}</span>}
      </div>
    </>
  )
}
