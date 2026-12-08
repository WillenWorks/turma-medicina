import type { AgendaItem } from '@turma/shared'
import { groupByDay } from '../../lib/calendar'
import { addDays, formatDayShort, startOfWeek } from '../../lib/dates'
import { AgendaItemCard } from '../AgendaItemCard'

/** Segunda a sábado; o domingo só aparece quando tem algo. No celular os dias ficam empilhados. */
export function WeekView({ items, date, today }: { items: AgendaItem[]; date: string; today: string }) {
  const start = startOfWeek(date)
  const byDay = groupByDay(items)
  const sunday = addDays(start, 6)
  const days = Array.from({ length: byDay.has(sunday) ? 7 : 6 }, (_, i) => addDays(start, i))

  return (
    <div className={`grid gap-4 md:grid-cols-3 ${days.length === 7 ? 'xl:grid-cols-7' : 'xl:grid-cols-6'}`}>
      {days.map((day) => {
        const { weekday, day: dm } = formatDayShort(day)
        const dayItems = byDay.get(day) ?? []
        const isToday = day === today
        return (
          <section key={day} aria-label={`${weekday} ${dm}`} className="min-w-0">
            <h2
              className={`mb-2 flex items-baseline gap-2 border-b-2 pb-1 font-sans text-sm font-bold uppercase ${
                isToday ? 'border-gold-500 text-brand' : 'border-line text-ink-muted'
              }`}
            >
              {weekday} <span className="font-display text-xl normal-case">{dm}</span>
              {isToday && <span className="ml-auto text-xs text-gold-700">hoje</span>}
            </h2>
            {dayItems.length === 0 ? (
              <p className="py-2 text-sm text-ink-muted/80">—</p>
            ) : (
              <ol className="space-y-2">
                {dayItems.map((item) => (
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
  )
}
