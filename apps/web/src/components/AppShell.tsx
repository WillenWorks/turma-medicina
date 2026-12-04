import { BookOpen, CalendarCog, CalendarDays, Home, ListChecks, Menu, ShieldCheck, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { canPublish, ROLE_LABELS } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { Brasao } from './Brasao'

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
  // No desktop há espaço: a barra lateral mostra também as telas que no celular ficam em Mais.
  const sideNav = [
    ...NAV.filter((n) => n.to !== '/mais'),
    { to: '/turma', label: 'Turma', icon: Users },
    ...(me && canPublish(me.user.role) ? [{ to: '/grade', label: 'Grade semanal', icon: CalendarCog }] : []),
    ...(me?.user.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: ShieldCheck }] : []),
    { to: '/mais', label: 'Perfil', icon: Menu },
  ]

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col bg-emerald-900 text-ivory md:flex">
        <div className="flex items-center gap-3 border-b border-gold-500/30 px-5 py-5">
          <Brasao size={44} />
          <div>
            <p className="font-display text-xl leading-tight font-bold text-gold-300">Medicina</p>
            <p className="text-xs tracking-wide text-ivory/70">Unifacvest · 2026–2032</p>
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
            </NavLink>
          ))}
        </nav>
        {me && (
          <div className="border-t border-gold-500/30 p-4 text-sm">
            <p className="truncate font-semibold">{me.user.name}</p>
            <p className="text-ivory/70">
              {ROLE_LABELS[me.user.role]}
              {subgroup ? ` · ${subgroup}` : ''}
            </p>
          </div>
        )}
      </aside>

      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-3 bg-emerald-900 px-4 py-3 text-ivory shadow md:hidden">
          <Brasao size={32} />
          <p className="font-display text-lg font-bold text-gold-300">Medicina 2026–2032</p>
          {subgroup && <span className="ml-auto rounded-full bg-emerald-700 px-2.5 py-0.5 text-sm font-semibold text-gold-300">{subgroup}</span>}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-10">
          <Outlet />
        </main>

        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-emerald-700' : 'text-ink-muted'}`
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
