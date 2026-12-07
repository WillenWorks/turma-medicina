import { useQuery } from '@tanstack/react-query'
import { CalendarArrowDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { canPublish, type AgendaItem, type GroupResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { AgendaItemCard } from '../components/AgendaItemCard'
import { EventFormDialog } from '../components/EventFormDialog'
import { ExportCalendarDialog } from '../components/ExportCalendarDialog'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { addDays, formatDayShort, localDateOf, rangeDays, startOfWeek, todayLocal } from '../lib/dates'

const WEEK_DAYS = 6
const ALL_GROUPS = 'todas' // segunda a sábado

export function AgendaPage() {
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const [formOpen, setFormOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const today = todayLocal()
  const weekStart = params.get('semana') ?? startOfWeek(today)
  const turmaParam = params.get('turma') ?? undefined
  // 'todas' = visão da liderança com todas as turmas/subturmas de uma vez.
  const allGroups = turmaParam === ALL_GROUPS
  const groupId = allGroups ? undefined : turmaParam
  const range = rangeDays(weekStart, 7)

  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const agenda = useQuery({
    queryKey: ['agenda', range.from, range.to, groupId, allGroups],
    queryFn: () => api.get<AgendaItem[]>('/agenda', { ...range, groupId, scope: allGroups ? 'all' : undefined }),
    placeholderData: (prev) => prev,
  })

  const days = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(weekStart, i))
  const byDay = new Map(days.map((d) => [d, [] as AgendaItem[]]))
  for (const item of agenda.data ?? []) byDay.get(localDateOf(item.startsAt))?.push(item)

  const setParam = (key: string, value: string | undefined) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    })

  const first = formatDayShort(days[0] ?? weekStart)
  const last = formatDayShort(days.at(-1) ?? weekStart)

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Agenda</h1>
          <p className="text-ink-muted">
            Semana de {first.day} a {last.day}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setExportOpen(true)} className="btn-ghost border border-line">
            <CalendarArrowDown size={18} aria-hidden /> Exportar
          </button>
          <button type="button" onClick={() => setFormOpen(true)} className="btn-primary">
            <Plus size={18} aria-hidden /> Novo
          </button>
        </div>
      </header>

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-lg border border-line bg-white">
          <button type="button" className="btn-ghost px-3" aria-label="Semana anterior" onClick={() => setParam('semana', addDays(weekStart, -7))}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setParam('semana', undefined)}>
            Esta semana
          </button>
          <button type="button" className="btn-ghost px-3" aria-label="Próxima semana" onClick={() => setParam('semana', addDays(weekStart, 7))}>
            <ChevronRight size={20} />
          </button>
        </div>
        <label className="sr-only" htmlFor="agenda-group">Ver agenda de</label>
        <select
          id="agenda-group"
          className="field w-auto"
          value={turmaParam ?? ''}
          onChange={(e) => setParam('turma', e.target.value || undefined)}
        >
          <option value="">Minha turma</option>
          {me && canPublish(me.user.role) && <option value={ALL_GROUPS}>Toda a turma (A e B)</option>}
          {groups.data
            ?.filter((g) => g.kind !== 'periodo')
            .map((g) => (
              <option key={g.id} value={g.id}>{g.name}</option>
            ))}
        </select>
      </div>

      {agenda.isLoading && <Skeleton lines={4} />}
      {agenda.isError && <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />}

      {agenda.data && (
        <>
          {agenda.data.length === 0 && (
            <div className="mb-5">
              <EmptyState title="Semana sem itens">
                A grade fixa das aulas ainda não foi cadastrada. Eventos, provas e compromissos pessoais aparecem aqui assim que forem criados.
              </EmptyState>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
            {days.map((day) => {
              const { weekday, day: dm } = formatDayShort(day)
              const items = byDay.get(day) ?? []
              const isToday = day === today
              return (
                <section key={day} aria-label={`${weekday} ${dm}`} className="min-w-0">
                  <h2
                    className={`mb-2 flex items-baseline gap-2 border-b-2 pb-1 font-sans text-sm font-bold uppercase ${
                      isToday ? 'border-gold-500 text-emerald-800' : 'border-line text-ink-muted'
                    }`}
                  >
                    {weekday} <span className="font-display text-xl normal-case">{dm}</span>
                    {isToday && <span className="ml-auto text-xs text-gold-700">hoje</span>}
                  </h2>
                  {items.length === 0 ? (
                    <p className="py-2 text-sm text-ink-muted/80">—</p>
                  ) : (
                    <ol className="space-y-2">
                      {items.map((item) => (
                        <li key={item.id}>
                          <AgendaItemCard item={item} compact />
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )
            })}
          </div>
        </>
      )}

      {exportOpen && <ExportCalendarDialog onClose={() => setExportOpen(false)} />}
      {me && <EventFormDialog open={formOpen} onClose={() => setFormOpen(false)} role={me.user.role} defaultDate={today < weekStart ? weekStart : today} />}
    </div>
  )
}
