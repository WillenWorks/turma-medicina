import { useState, type FormEvent } from 'react'
import { useMe, useRefreshMe } from '../auth/useMe'
import { Brasao } from '../components/Brasao'
import { api } from '../lib/api'

export function ClaimPage() {
  const { data: me } = useMe()
  const refresh = useRefreshMe()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const pending = me?.status === 'pending_approval'

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.post('/auth/claim', { codigo: new FormData(e.currentTarget).get('codigo') })
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível confirmar.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    await api.post('/auth/logout')
    await refresh()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-parchment px-4">
      <div className="card w-full max-w-md p-6">
        <div className="flex items-center gap-3">
          <Brasao size={44} />
          <div>
            <h1 className="text-2xl">Olá, {me?.user.name.split(' ')[0]}!</h1>
            <p className="text-sm text-ink-muted">{me?.user.email}</p>
          </div>
        </div>

        {pending ? (
          <div className="mt-5 rounded-lg bg-gold-100 p-4">
            <p className="font-semibold text-brand-strong">Pedido de acesso enviado</p>
            <p className="mt-1 text-sm text-ink">
              Não conseguimos confirmar sua matrícula automaticamente. O admin da turma vai revisar e liberar seu acesso — normalmente no mesmo dia.
            </p>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5">
            <p className="text-ink">
              Não encontramos seu nome no relatório da turma. Para liberar o acesso, informe seu <strong>código de matrícula</strong> (aparece no Unimestre).
            </p>
            <label htmlFor="codigo" className="label mt-4">Código de matrícula</label>
            <input
              id="codigo"
              name="codigo"
              inputMode="numeric"
              pattern="\d{3,10}"
              required
              autoComplete="off"
              className="field text-lg tracking-widest"
              aria-describedby={error ? 'claim-error' : undefined}
            />
            {error && (
              <p id="claim-error" role="alert" className="mt-2 text-sm font-semibold text-danger">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className="btn-primary mt-4 w-full">
              {busy ? 'Confirmando…' : 'Confirmar matrícula'}
            </button>
          </form>
        )}

        <button type="button" onClick={() => void logout()} className="btn-ghost mt-3 w-full">
          Sair e usar outra conta
        </button>
      </div>
    </div>
  )
}
