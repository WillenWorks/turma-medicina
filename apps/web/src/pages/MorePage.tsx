import { BarChart3, Building2, CalendarCog, CircleHelp, ContactRound, Layers, LogOut, MessagesSquare, Settings, ShieldAlert, ShieldCheck, Users, Wrench } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ROLE_LABELS, canPublish } from '@turma/shared'
import { useMe, useRefreshMe } from '../auth/useMe'
import { RoleBadge } from '../components/RoleBadge'
import { InstallApp } from '../components/InstallApp'
import { SupportButton } from '../components/SupportNotice'
import { api } from '../lib/api'
import { clearOfflineData } from '../lib/offline-cache'
import { usePlatformAdmin } from './PlatformRequestsPage'

export function MorePage() {
  const { data: me } = useMe()
  const refresh = useRefreshMe()
  const qc = useQueryClient()
  const platformAdmin = usePlatformAdmin()
  if (!me) return null

  async function logout() {
    await api.post('/auth/logout')
    // Os dados guardados para uso sem internet saem junto com a conta.
    clearOfflineData(qc)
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

      <InstallApp />

      <Link to="/configuracoes" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
        <Settings size={20} aria-hidden /> Configurações
        <span className="ml-auto text-sm font-normal text-ink-muted">tema, texto, e-mails</span>
      </Link>

      <Link to="/grupos" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
        <MessagesSquare size={20} aria-hidden /> Grupos
        <span className="ml-auto text-sm font-normal text-ink-muted">murais e grupos de estudo</span>
      </Link>

      <Link to="/professores" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
        <ContactRound size={20} aria-hidden /> Professores
        <span className="ml-auto text-sm font-normal text-ink-muted">WhatsApp e e-mail</span>
      </Link>

      <Link to="/turma" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
        <Users size={20} aria-hidden /> Turma e subturmas
      </Link>

      <a href="/ajuda" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
        <CircleHelp size={20} aria-hidden /> Como o site funciona
        <span className="ml-auto text-sm font-normal text-ink-muted">ajuda e privacidade</span>
      </a>

      <SupportButton className="mx-auto flex items-center gap-2 text-sm text-ink-muted hover:text-brand" />

      {platformAdmin && (
        <Link to="/plataforma/pedidos" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
          <Building2 size={20} aria-hidden /> Pedidos de turma (plataforma)
        </Link>
      )}

      {platformAdmin && (
        <Link to="/plataforma/painel" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
          <BarChart3 size={20} aria-hidden /> Painel da plataforma
          <span className="ml-auto text-sm font-normal text-ink-muted">uso e tendência das turmas</span>
        </Link>
      )}

      {me.user.role === 'admin' && (
        <Link to="/admin" className="card flex min-h-14 items-center gap-3 px-4 font-semibold text-brand">
          <ShieldCheck size={20} aria-hidden /> Painel do admin
        </Link>
      )}

      {canPublish(me.user.role) && (
        <section className="card p-4">
          <h2 className="text-xl">Gestão da turma</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/turma/montar" className="btn-primary">
              <Wrench size={18} aria-hidden /> Montar a turma
            </Link>
            <Link to="/grade" className="btn-ghost border border-line">
              <CalendarCog size={18} aria-hidden /> Grade semanal
            </Link>
            <Link to="/turma/divisoes" className="btn-ghost border border-line">
              <Layers size={18} aria-hidden /> Divisões
            </Link>
            <Link to="/admin/denuncias" className="btn-ghost border border-line">
              <ShieldAlert size={18} aria-hidden /> Denúncias do mural
            </Link>
          </div>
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
