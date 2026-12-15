import { Bell, BookOpen, CalendarCog, CalendarDays, ContactRound, Home, ListChecks, Menu, MessagesSquare, Search, ShieldCheck, Users } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { useNotificationFeed } from '../lib/useNotifications'
import { canPublish } from '@turma/shared'
import { RoleBadge } from './RoleBadge'
import { useMe } from '../auth/useMe'
import { Brasao } from './Brasao'
import { useAuthOptions } from '../lib/cohort'
import { OfflineBanner, UpdatePrompt, useAppBadge } from './AppStatus'
import { SupportButton, SupportNoticeOnce } from './SupportNotice'

const NAV = [
  { to: '/', label: 'Hoje', icon: Home, end: true },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/tarefas', label: 'Tarefas', icon: ListChecks },
  { to: '/disciplinas', label: 'Disciplinas', icon: BookOpen },
  { to: '/mais', label: 'Mais', icon: Menu },
]

export function AppShell() {
  const { data: me } = useMe()
  const subgroup = me?.student?.groups.find((g) => g.kind === 'subturma')?.code
  const unread = useNotificationFeed()
  useAppBadge(unread)
  const badge = unread > 99 ? '99+' : String(unread)
  // No desktop há espaço: a barra lateral mostra também as telas que no celular ficam em Mais.
  const sideNav = [
    ...NAV.filter((n) => n.to !== '/mais'),
    { to: '/professores', label: 'Professores', icon: ContactRound },
    { to: '/buscar', label: 'Buscar', icon: Search },
    { to: '/avisos', label: 'Avisos', icon: Bell },
    { to: '/grupos', label: 'Grupos', icon: MessagesSquare },
    { to: '/turma', label: 'Turma', icon: Users },
    ...(me && canPublish(me.user.role) ? [{ to: '/grade', label: 'Grade semanal', icon: CalendarCog }] : []),
    ...(me?.user.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
    { to: '/mais', label: 'Perfil', icon: Menu },
  ]

  // Turma 1 mantém o cabeçalho de sempre; as outras mostram o próprio nome (spec 0026).
  const { cohort } = useAuthOptions()
  const isDefaultCohort = cohort.crest === 'default'

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-emerald-900 text-ivory md:flex">
        <div className="flex items-center gap-3 border-b border-gold-500/30 px-5 py-5">
          <Brasao size={44} />
          <div>
            {isDefaultCohort ? (
              <>
                <p className="font-display text-xl leading-tight font-bold text-gold-300">Medicina</p>
                <p className="text-xs tracking-wide text-ivory/70">Unifacvest · 2026–2032</p>
              </>
            ) : (
              <>
                <p className="line-clamp-2 font-display text-lg leading-tight font-bold text-gold-300">{cohort.name}</p>
                {cohort.tagline && <p className="line-clamp-2 text-xs tracking-wide text-ivory/70">{cohort.tagline}</p>}
              </>
            )}
          </div>
        </div>
        <nav aria-label="Principal" className="flex-1 space-y-1 p-3">
          {sideNav.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-11 items-center gap-3 rounded-lg px-3 font-semibold transition-colors ${
                  isActive ? 'bg-emerald-700 text-gold-300' : 'text-ivory/85 hover:bg-emerald-800'
                }`
              }
            >
              <Icon size={20} aria-hidden />
              {label}
              {to === '/avisos' && unread > 0 && (
                <span className="ml-auto rounded-full bg-gold-500 px-2 text-xs font-bold leading-5 text-emerald-950" aria-label={`${unread} não lidos`}>
                  {badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        {me && (
          <div className="border-t border-gold-500/30 p-4 text-sm">
            <p className="truncate font-semibold">{me.user.name}</p>
            <p className="mt-1 flex items-center gap-2 text-ivory/70">
              <RoleBadge role={me.user.role} size="md" />
              {me.user.role === 'aluno' ? 'Aluno(a)' : null}
              {subgroup ? <span>· {subgroup}</span> : null}
            </p>
          </div>
        )}
        <SupportButton className="flex items-center gap-2 px-5 pb-4 text-xs text-ivory/60 hover:text-gold-300" />
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-3 bg-emerald-900 px-4 py-3 text-ivory shadow md:hidden">
          <Brasao size={32} />
          <p className="min-w-0 truncate font-display text-lg font-bold whitespace-nowrap text-gold-300">
            {isDefaultCohort ? (
              <>
                Medicina<span className="hidden min-[400px]:inline"> 2026–2032</span>
              </>
            ) : (
              cohort.name
            )}
          </p>
          {subgroup && <span className="ml-auto rounded-full bg-emerald-700 px-2.5 py-0.5 text-sm font-semibold text-gold-300">{subgroup}</span>}
          <Link to="/buscar" className={`flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-emerald-800 ${subgroup ? '' : 'ml-auto'}`} aria-label="Buscar">
            <Search size={22} className="text-gold-300" aria-hidden />
          </Link>
          <Link to="/avisos" className="relative flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-emerald-800" aria-label={unread ? `Avisos: ${unread} não lidos` : 'Avisos'}>
            <Bell size={22} className="text-gold-300" aria-hidden />
            {unread > 0 && (
              <span className="absolute top-1 right-0.5 min-w-5 rounded-full bg-gold-500 px-1 text-center text-[11px] font-bold leading-5 text-emerald-950">{badge}</span>
            )}
          </Link>
        </header>

        <SupportNoticeOnce />
        <OfflineBanner />
        <UpdatePrompt />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-10">
          <Outlet />
        </main>

        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-brand' : 'text-ink-muted'}`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon size={22} aria-hidden className={isActive ? 'text-gold-500' : ''} />
                  {label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
