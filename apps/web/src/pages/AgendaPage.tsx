import { useQuery } from '@tanstack/react-query'
import { CalendarArrowDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useRef, useState, type TouchEvent } from 'react'
import { useSearchParams } from 'react-router'
import { AGENDA_VIEW_LABELS, AGENDA_VIEWS, canPublish, type AgendaItem, type AgendaView, type GroupResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { DayView } from '../components/agenda/DayView'
import { ListView } from '../components/agenda/ListView'
import { MonthView } from '../components/agenda/MonthView'
import { WeekView } from '../components/agenda/WeekView'
import { DisciplineChips } from '../components/DisciplineChips'
import { EventFormDialog } from '../components/EventFormDialog'
import { ExportCalendarDialog } from '../components/ExportCalendarDialog'
import { Segmented } from '../components/Segmented'
import { ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'
import { navigate, viewRange } from '../lib/calendar'
import { addDays, formatDayLong, formatDayShort, formatMonth, rangeDays, startOfWeek, todayLocal } from '../lib/dates'
import { usePreferences } from '../lib/preferences'

const ALL_GROUPS = 'todas'
const SWIPE_MIN_PX = 70
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const PREV_LABEL: Record<AgendaView, string> = { dia: 'Dia anterior', semana: 'Semana anterior', mes: 'Mês anterior', lista: 'Dias anteriores' }
const NEXT_LABEL: Record<AgendaView, string> = { dia: 'Próximo dia', semana: 'Próxima semana', mes: 'Próximo mês', lista: 'Próximos dias' }

function periodLabel(view: AgendaView, date: string): string {
  switch (view) {
    case 'dia':
      return formatDayLong(date)
    case 'semana': {
      const start = startOfWeek(date)
      return `Semana de ${formatDayShort(start).day} a ${formatDayShort(addDays(start, 5)).day}`
    }
    case 'mes':
      return formatMonth(date)
    case 'lista':
      return `A partir de ${formatDayShort(date).day}`
  }
}

/** Arrastar para o lado troca o período (dia/semana/mês), como nos apps de calendário. */
function useSwipe(onPrev: () => void, onNext: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      const t = e.touches[0]
      start.current = t ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: TouchEvent) => {
      const t = e.changedTouches[0]
      const s = start.current
      start.current = null
      if (!t || !s) return
      const dx = t.clientX - s.x
      const dy = t.clientY - s.y
      if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 2) return
      if (dx > 0) onPrev()
      else onNext()
    },
  }
}

export function AgendaPage() {
  const { data: me } = useMe()
  const { prefs } = usePreferences()
  const [params, setParams] = useSearchParams()
  const [formOpen, setFormOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const today = todayLocal()

  const visao = params.get('visao')
  const view: AgendaView = AGENDA_VIEWS.includes(visao as AgendaView) ? (visao as AgendaView) : prefs.agendaView
  // "semana" é o parâmetro antigo (antes da 0010): links salvos continuam funcionando.
  const rawDate = params.get('data') ?? params.get('semana')
  const date = rawDate && DATE_PATTERN.test(rawDate) ? rawDate : today
  const disciplineId = params.get('disciplina')
  const turmaParam = params.get('turma') ?? undefined
  // 'todas' = visão da liderança com todas as turmas/subturmas de uma vez.
  const allGroups = turmaParam === ALL_GROUPS
  const groupId = allGroups ? undefined : turmaParam

  const setParam = (key: string, value: string | null | undefined, replace = false) =>
    setParams(
      (p) => {
        p.delete('semana')
        if (value) p.set(key, value)
        else p.delete(key)
        return p
      },
      { replace },
    )
  const go = (dir: 1 | -1) => setParam('data', navigate(view, date, dir), true)
  const swipe = useSwipe(
    () => go(-1),
    () => go(1),
  )

  const fetchRange = (start: string, days: number) =>
    api.get<AgendaItem[]>('/agenda', { ...rangeDays(start, days), groupId, scope: allGroups ? 'all' : undefined })

  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const range = viewRange(view, date)
  const agenda = useQuery({
    queryKey: ['agenda', range.start, range.days, groupId, allGroups],
    queryFn: () => fetchRange(range.start, range.days),
    placeholderData: (prev) => prev,
    enabled: view !== 'lista',
  })
  const items = (agenda.data ?? []).filter((i) => !disciplineId || i.disciplineId === disciplineId)

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl md:text-4xl">Agenda</h1>
          <p className="text-ink-muted first-letter:uppercase" aria-live="polite">
            {periodLabel(view, date)}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setExportOpen(true)} className="btn-ghost border border-line" aria-label="Exportar para o calendário do celular">
            <CalendarArrowDown size={18} aria-hidden /> <span className="hidden sm:inline">Exportar</span>
          </button>
          <button type="button" onClick={() => setFormOpen(true)} className="btn-primary">
            <Plus size={18} aria-hidden /> Novo
          </button>
        </div>
      </header>

      <div className="mb-3 grid gap-2 md:flex md:flex-wrap md:items-center">
        <div className="md:w-80">
          <Segmented
            name="visao"
            legend="Visão da agenda"
            hideLegend
            options={AGENDA_VIEWS}
            value={view}
            onChange={(v) => setParam('visao', v)}
            render={(v) => AGENDA_VIEW_LABELS[v]}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-line bg-surface">
            <button type="button" className="btn-ghost px-3" aria-label={PREV_LABEL[view]} onClick={() => go(-1)}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" className="btn-ghost px-3 text-sm" onClick={() => setParam('data', null, true)} aria-current={date === today ? 'date' : undefined}>
              Hoje
            </button>
            <button type="button" className="btn-ghost px-3" aria-label={NEXT_LABEL[view]} onClick={() => go(1)}>
              <ChevronRight size={20} />
            </button>
          </div>
          <label className="sr-only" htmlFor="agenda-group">Ver agenda de</label>
          <select id="agenda-group" className="field w-auto min-w-0 flex-1" value={turmaParam ?? ''} onChange={(e) => setParam('turma', e.target.value || undefined)}>
            <option value="">Minha turma</option>
            {me && canPublish(me.user.role) && <option value={ALL_GROUPS}>Toda a turma (A e B)</option>}
            {groups.data
              ?.filter((g) => g.kind !== 'periodo')
              .map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
          </select>
        </div>
      </div>

      <div className="mb-5">
        <DisciplineChips value={disciplineId} onChange={(id) => setParam('disciplina', id, true)} />
      </div>

      <div {...(view === 'lista' ? {} : swipe)} className={agenda.isPlaceholderData ? 'opacity-60 transition-opacity' : ''}>
        {view === 'lista' ? (
          <ListView date={date} today={today} disciplineId={disciplineId} queryKey={[groupId, allGroups]} fetchRange={fetchRange} />
        ) : agenda.isLoading ? (
          <Skeleton lines={4} />
        ) : agenda.isError ? (
          <ErrorState error={agenda.error} onRetry={() => void agenda.refetch()} />
        ) : view === 'dia' ? (
          <DayView items={items} isToday={date === today} />
        ) : view === 'mes' ? (
          <MonthView items={items} date={date} today={today} onSelect={(d) => setParam('data', d, true)} />
        ) : (
          <WeekView items={items} date={date} today={today} />
        )}
      </div>

      {exportOpen && <ExportCalendarDialog onClose={() => setExportOpen(false)} />}
      {me && formOpen && <EventFormDialog onClose={() => setFormOpen(false)} role={me.user.role} defaultDate={date < today ? today : date} />}
    </div>
  )
}
