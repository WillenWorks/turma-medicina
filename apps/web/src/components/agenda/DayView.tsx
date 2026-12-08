import { useEffect, useState } from 'react'
import type { AgendaItem } from '@turma/shared'
import { layoutLanes, timelinePosition } from '../../lib/calendar'
import { formatTime } from '../../lib/dates'
import { AgendaItemCard } from '../AgendaItemCard'

const DAY = { startHour: 7, endHour: 23 }
const HOURS = DAY.endHour - DAY.startHour
const HOUR_HEIGHT_REM = 4
const NOW_REFRESH_MS = 60_000
/** Cabe o tipo + o título mesmo num item curto ou sem horário de fim (ex.: prova marcada só com o início). */
const MIN_BLOCK_REM = 3.5

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number]
  return h * 60 + m
}

/** Linha do tempo 07h–23h com itens lado a lado quando se sobrepõem; "dia todo" fica no topo. */
export function DayView({ items, isToday }: { items: AgendaItem[]; isToday: boolean }) {
  const allDay = items.filter((i) => i.allDay)
  const timed = items
    .filter((i) => !i.allDay)
    .map((item) => {
      const start = formatTime(item.startsAt)
      const end = item.endsAt ? formatTime(item.endsAt) : null
      const startMin = toMinutes(start)
      // Sem fim (ou fim "antes" do início, quando passa da meia-noite): 30 min, como em timelinePosition.
      const endMin = end && toMinutes(end) > startMin ? toMinutes(end) : startMin + 30
      return { item, start, end, startMin, endMin }
    })
    .sort((a, b) => a.startMin - b.startMin)
  const lanes = layoutLanes(timed.map((t) => ({ start: t.startMin, end: t.endMin })))

  const [now, setNow] = useState(() => formatTime(new Date().toISOString()))
  useEffect(() => {
    if (!isToday) return
    const id = setInterval(() => setNow(formatTime(new Date().toISOString())), NOW_REFRESH_MS)
    return () => clearInterval(id)
  }, [isToday])
  const nowMin = toMinutes(now)
  const showNow = isToday && nowMin >= DAY.startHour * 60 && nowMin <= DAY.endHour * 60

  return (
    <div className="space-y-3">
      {allDay.length > 0 && (
        <section aria-label="Dia todo">
          <h2 className="mb-1.5 font-sans text-xs font-bold tracking-wide text-ink-muted uppercase">Dia todo</h2>
          <ol className="grid gap-2 md:grid-cols-2">
            {allDay.map((item) => (
              <li key={item.id}>
                <AgendaItemCard item={item} compact />
              </li>
            ))}
          </ol>
        </section>
      )}

      {items.length === 0 && <p className="text-sm text-ink-muted">Nada neste dia.</p>}

      <div className="grid grid-cols-[3rem_1fr]">
        <ol aria-hidden className="relative" style={{ height: `${HOURS * HOUR_HEIGHT_REM}rem` }}>
          {Array.from({ length: HOURS }, (_, i) => (
            <li key={i} className="absolute -translate-y-2 text-xs tabular-nums text-ink-muted" style={{ top: `${(i / HOURS) * 100}%` }}>
              {String(DAY.startHour + i).padStart(2, '0')}h
            </li>
          ))}
        </ol>
        <div className="relative border-l border-line" style={{ height: `${HOURS * HOUR_HEIGHT_REM}rem` }}>
          {Array.from({ length: HOURS }, (_, i) => (
            <div key={i} aria-hidden className="absolute inset-x-0 border-t border-line/70" style={{ top: `${(i / HOURS) * 100}%` }} />
          ))}
          <ol>
            {timed.map(({ item, start, end }, i) => {
              const pos = timelinePosition(start, end, DAY)
              const lane = lanes[i] ?? { lane: 0, lanes: 1 }
              return (
                <li
                  key={item.id}
                  className="absolute px-0.5"
                  style={{ top: `${pos.top}%`, height: `${pos.height}%`, minHeight: `${MIN_BLOCK_REM}rem`, left: `${(lane.lane / lane.lanes) * 100}%`, width: `${100 / lane.lanes}%` }}
                >
                  <AgendaItemCard item={item} compact fill />
                </li>
              )
            })}
          </ol>
          {showNow && (
            <div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" style={{ top: `${timelinePosition(now, now, DAY).top}%` }}>
              <span className="-ml-1.5 size-3 rounded-full bg-danger" />
              <span className="h-0.5 flex-1 bg-danger" />
              <span className="sr-only">Agora: {now}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
