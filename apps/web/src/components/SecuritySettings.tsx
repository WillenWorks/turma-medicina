import { useMutation } from '@tanstack/react-query'
import { KeyRound, MonitorSmartphone } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useMe } from '../auth/useMe'
import { api } from '../lib/api'
import { FormError } from './Dialog'
import { PasswordField, PasswordHints, passwordReady } from './PasswordField'
import { useToast } from './Toasts'

/** Configurações → Segurança (spec 0017): trocar a senha e desconectar os outros aparelhos. */
export function SecuritySettings() {
  const { data: me } = useMe()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const owner = { name: me?.user.name ?? '', email: me?.user.email ?? '' }

  const change = useMutation({
    mutationFn: () => api.post('/auth/password/set', { password, currentPassword: current }),
    onSuccess: () => {
      setOpen(false)
      setCurrent('')
      setPassword('')
      setConfirm('')
      toast({ title: 'Senha trocada', body: 'Os outros aparelhos foram desconectados.' })
    },
  })
  const others = useMutation({
    mutationFn: () => api.post<{ revoked: number }>('/auth/sessions/revoke-others'),
    onSuccess: (r) =>
      toast({ title: r.revoked ? `${r.revoked} ${r.revoked === 1 ? 'aparelho desconectado' : 'aparelhos desconectados'}` : 'Nenhum outro aparelho conectado' }),
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (passwordReady(password, confirm, owner)) change.mutate()
  }

  return (
    <div className="space-y-4">
      {open ? (
        <form onSubmit={submit} className="max-w-md">
          <input type="text" name="username" autoComplete="username" value={me?.user.email.split('@')[0] ?? ''} readOnly hidden />
          <PasswordField id="current-password" name="current" label="Senha atual" autoComplete="current-password" value={current} onChange={setCurrent} autoFocus />
          <div className="mt-3">
            <PasswordField id="settings-new-password" name="password" label="Senha nova" autoComplete="new-password" value={password} onChange={setPassword} describedBy="settings-password-hints" />
          </div>
          <div className="mt-3">
            <PasswordField id="settings-confirm-password" name="confirm" label="Repita a senha nova" autoComplete="new-password" value={confirm} onChange={setConfirm} />
          </div>
          <PasswordHints id="settings-password-hints" password={password} confirm={confirm} owner={owner} />
          <FormError error={change.error} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={change.isPending || !current || !passwordReady(password, confirm, owner)}>
              {change.isPending ? 'Salvando…' : 'Salvar senha nova'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="btn-ghost -ml-4" onClick={() => setOpen(true)}>
          <KeyRound size={18} aria-hidden /> Trocar senha
        </button>
      )}

      <div className="border-t border-line pt-4">
        <p className="text-sm text-ink-muted">Entrou num computador emprestado e esqueceu de sair? Isso encerra a conta em todos os outros aparelhos; este continua conectado.</p>
        <button type="button" className="btn-ghost mt-1 -ml-4" disabled={others.isPending} onClick={() => others.mutate()}>
          <MonitorSmartphone size={18} aria-hidden /> {others.isPending ? 'Desconectando…' : 'Desconectar outros aparelhos'}
        </button>
        <FormError error={others.error} />
      </div>
    </div>
  )
}
