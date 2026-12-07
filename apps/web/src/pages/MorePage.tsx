import { Bell, CalendarCog, LogOut, ShieldCheck, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { ROLE_LABELS, canPublish } from '@turma/shared'
import { useMe, useRefreshMe } from '../auth/useMe'
import { RoleBadge } from '../components/RoleBadge'
import { api } from '../lib/api'

export function MorePage() {
  const { data: me } = useMe()
  const refresh = useRefreshMe()
  const [savingPref, setSavingPref] = useState(false)

  async function toggleEmail(enabled: boolean) {
    setSavingPref(true)
    try {
      await api.post('/me/preferences', { notifyEmail: enabled })
      await refresh()
    } finally {
      setSavingPref(false)
    }
  }
  if (!me) return null

  async function logout() {
    await api.post('/auth/logout')
    await refresh()
  }

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-3xl md:text-4xl">Mais</h1>
      <section className="card p-4">
        <h2 className="text-xl">Seu perfil</h2>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-ink-muted">Nome</dt>
          <dd>{me.student?.nome ?? me.user.name}</dd>
          <dt className="text-ink-muted">E-mail</dt>
          <dd className="break-all">{me.user.email}</dd>
          <dt className="text-ink-muted">Papel</dt>
          <dd className="flex items-center gap-2">
            {ROLE_LABELS[me.user.role]} <RoleBadge role={me.user.role} />
          </dd>
          <dt className="text-ink-muted">Turmas</dt>
          <dd>{me.student?.groups.map((g) => g.code).join(' · ') || '—'}</dd>
        </dl>
      </section>

      <section className="card p-4">
        <h2 className="flex items-center gap-2 text-xl">
          <Bell size={20} className="text-gold-700" aria-hidden /> Notificações
        </h2>
        <label className="mt-2 flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-5 accent-emerald-700"
            checked={me.user.notifyEmail}
            disabled={savingPref}
            onChange={(e) => void toggleEmail(e.target.checked)}
          />
          <span>
            <span className="font-semibold">Receber avisos importantes por e-mail</span>
            <span className="block text-sm text-ink-muted">Provas novas, lembretes de prova, aulas canceladas e avisos da liderança. No site você recebe tudo sempre.</span>
          </span>
        </label>
      </section>

      <Link to="/turma" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-emerald-800">
        <Users size={20} aria-hidden /> Turma e subturmas
      </Link>

      {me.user.role === 'admin' && (
        <Link to="/admin" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-emerald-800">
          <ShieldCheck size={20} aria-hidden /> Painel do admin
        </Link>
      )}

      {canPublish(me.user.role) && (
        <section className="card p-4">
          <h2 className="text-xl">Gestão da turma</h2>
          <Link to="/grade" className="btn-primary mt-3">
            <CalendarCog size={18} aria-hidden /> Grade semanal
          </Link>
          <p className="mt-3 text-sm text-ink-muted">
            Para mudar uma aula específica (cancelar, juntar A e B, trocar sala), abra a aula na Agenda e use “Editar esta aula”.
          </p>
        </section>
      )}

      <button type="button" onClick={() => void logout()} className="btn-ghost border border-line">
        <LogOut size={18} aria-hidden /> Sair
      </button>
    </div>
  )
}
