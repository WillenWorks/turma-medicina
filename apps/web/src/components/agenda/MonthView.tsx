import type { AgendaItem } from '@turma/shared'
import { groupByDay, monthGrid } from '../../lib/calendar'
import { formatDayLong, formatTime } from '../../lib/dates'
import { AgendaItemCard } from '../AgendaItemCard'

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const MAX_DOTS = 4
const MAX_TITLES = 3
const DEFAULT_COLOR = '#1F8A74'

const isExam = (i: AgendaItem) => i.type === 'prova' || i.type === 'trabalho'

/**
 * Grade do mês. Celular: pontos (dourado = prova/trabalho) e a lista do dia tocado embaixo.
 * Computador: títulos curtos dos eventos e a contagem de aulas em cada célula.
 */
export function MonthView({ items, date, today, onSelect }: { items: AgendaItem[]; date: string; today: string; onSelect: (date: string) => void }) {
  const grid = monthGrid(date)
  const byDay = groupByDay(items)
  const selected = byDay.get(date) ?? []

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line bg-parchment/60" aria-hidden>
          {WEEKDAYS.map((w) => (
            <span key={w} className="py-1.5 text-center text-xs font-bold tracking-wide text-ink-muted uppercase">
              {w}
            </span>
          ))}
        </div>
        {Array.from({ length: 6 }, (_, week) => (
          <div key={week} className="grid grid-cols-7">
            {grid.slice(week * 7, week * 7 + 7).map((cell) => {
              const dayItems = byDay.get(cell.date) ?? []
              const events = dayItems.filter((i) => i.source === 'event')
              const classes = dayItems.length - events.length
              const isSelected = cell.date === date
              const isToday = cell.date === today
              const label = `${formatDayLong(cell.date)}: ${dayItems.length ? `${events.length} evento(s), ${classes} aula(s)` : 'nada'}`
              return (
                <button
                  key={cell.date}
                  type="button"
                  aria-pressed={isSelected}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={label}
                  onClick={() => onSelect(cell.date)}
                  className={`flex min-h-14 flex-col items-stretch gap-1 border-r border-b border-line p-1 text-left last:border-r-0 md:min-h-28 md:p-1.5 ${
                    cell.inMonth ? '' : 'bg-parchment/40 text-ink-muted/70'
                  } ${isSelected ? 'outline-2 -outline-offset-2 outline-teal-500' : 'hover:bg-teal-100/50'}`}
                >
                  <span
                    className={`flex size-7 items-center justify-center self-center rounded-full text-sm font-semibold tabular-nums md:self-start ${
                      isToday ? 'bg-brand text-surface' : ''
                    }`}
                  >
                    {Number(cell.date.slice(8))}
                  </span>

                  {/* Celular: pontos */}
                  <span className="flex flex-wrap justify-center gap-0.5 md:hidden" aria-hidden>
                    {events.slice(0, MAX_DOTS).map((e) => (
                      <span key={e.id} className={`size-1.5 rounded-full ${isExam(e) ? 'bg-gold-500' : ''}`} style={isExam(e) ? undefined : { backgroundColor: e.color ?? DEFAULT_COLOR }} />
                    ))}
                    {events.length === 0 && classes > 0 && <span className="size-1.5 rounded-full bg-line" />}
                  </span>

                  {/* Computador: títulos curtos */}
                  <span className="hidden min-w-0 flex-col gap-0.5 md:flex" aria-hidden>
                    {events.slice(0, MAX_TITLES).map((e) => (
                      <span
                        key={e.id}
                        className={`truncate rounded px-1 text-[11px] leading-4 font-semibold ${isExam(e) ? 'bg-gold-100 text-gold-700' : 'bg-teal-100 text-brand'}`}
                      >
                        {e.allDay ? '' : `${formatTime(e.startsAt)} `}
                        {e.disciplineShortName && e.type === 'prova' ? `Prova ${e.disciplineShortName}` : e.title}
                      </span>
                    ))}
                    {events.length > MAX_TITLES && <span className="px-1 text-[11px] text-ink-muted">+{events.length - MAX_TITLES}</span>}
                    {classes > 0 && <span className="px-1 text-[11px] text-ink-muted">{classes} aula{classes > 1 ? 's' : ''}</span>}
                  </span>
                </button>
              )
            })}
          </div>
        ))}
      </div>

      <section aria-labelledby="mes-dia">
        <h2 id="mes-dia" className="mb-2 text-xl first-letter:uppercase">
          {formatDayLong(date)}
          {date === today && <span className="ml-2 font-sans text-sm text-gold-700">hoje</span>}
        </h2>
        {selected.length === 0 ? (
          <p className="text-sm text-ink-muted">Nada neste dia.</p>
        ) : (
          <ol className="grid gap-2 md:grid-cols-2">
            {selected.map((item) => (
              <li key={item.id}>
                <AgendaItemCard item={item} compact />
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}
