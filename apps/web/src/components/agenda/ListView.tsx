import { useInfiniteQuery } from '@tanstack/react-query'
import type { AgendaItem } from '@turma/shared'
import { groupByDay, navigate, viewRange } from '../../lib/calendar'
import { addDays, formatDayLong } from '../../lib/dates'
import { AgendaItemCard } from '../AgendaItemCard'
import { ErrorState, Skeleton } from '../States'

/** Daqui para frente, só os dias com algo, em janelas de 14 dias ("Carregar mais"). */
export function ListView({
  date,
  today,
  disciplineId,
  queryKey,
  fetchRange,
}: {
  date: string
  today: string
  disciplineId: string | null
  queryKey: unknown[]
  fetchRange: (start: string, days: number) => Promise<AgendaItem[]>
}) {
  const { days } = viewRange('lista', date)
  const q = useInfiniteQuery({
    queryKey: ['agenda-lista', date, ...queryKey],
    initialPageParam: date,
    queryFn: ({ pageParam }) => fetchRange(pageParam, days),
    getNextPageParam: (_last, _all, lastParam) => navigate('lista', lastParam, 1),
  })

  if (q.isLoading) return <Skeleton lines={4} />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />

  const items = q.data?.pages.flat() ?? []
  const byDay = groupByDay(items, disciplineId)
  const loadedUntil = addDays(date, days * (q.data?.pages.length ?? 1) - 1)

  return (
    <div className="space-y-5">
      {byDay.size === 0 && <p className="text-sm text-ink-muted">Nada até {formatDayLong(loadedUntil)}.</p>}
      {[...byDay.entries()].map(([day, dayItems]) => (
        <section key={day} aria-label={formatDayLong(day)}>
          <h2 className={`mb-2 border-b-2 pb-1 text-lg first-letter:uppercase ${day === today ? 'border-gold-500 text-brand' : 'border-line'}`}>
            {formatDayLong(day)}
            {day === today && <span className="ml-2 font-sans text-sm text-gold-700">hoje</span>}
            {day === addDays(today, 1) && <span className="ml-2 font-sans text-sm text-ink-muted">amanhã</span>}
          </h2>
          <ol className="grid gap-2 md:grid-cols-2">
            {dayItems.map((item) => (
              <li key={item.id}>
                <AgendaItemCard item={item} compact />
              </li>
            ))}
          </ol>
        </section>
      ))}
      <button type="button" onClick={() => void q.fetchNextPage()} disabled={q.isFetchingNextPage} className="btn-ghost w-full border border-line">
        {q.isFetchingNextPage ? 'Carregando…' : `Carregar mais ${days} dias`}
      </button>
    </div>
  )
}
