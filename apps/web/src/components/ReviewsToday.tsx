import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpenCheck } from 'lucide-react'
import { Link } from 'react-router'
import { REVIEW_STEP_LABELS, type ReviewItem, type ReviewsTodayResponse } from '@turma/shared'
import { api } from '../lib/api'
import { formatDayShort } from '../lib/dates'
import { FormError } from './Dialog'

export const REVIEWS_KEY = ['reviews', 'today'] as const

const keyOf = (i: ReviewItem) => `${i.disciplineId}|${i.classDate}|${i.step}`

/** No cache, o item marcado ganha `done` (a API não devolve itens marcados; some na próxima busca). */
type CachedReview = ReviewItem & { done?: boolean }
type CachedReviews = Omit<ReviewsTodayResponse, 'items'> & { items: CachedReview[] }

/**
 * Hoje → "Revisar hoje" (spec 0016): aulas de 1 dia, 1 semana e 1 mês atrás.
 * O item marcado continua na tela (riscado) até a próxima busca, para dar para desmarcar. A marca vai para o
 * próprio cache (que também é a cópia sem internet): recarregar a página mostra o mesmo estado do servidor.
 */
export function ReviewsToday() {
  const qc = useQueryClient()
  const reviews = useQuery({ queryKey: REVIEWS_KEY, queryFn: () => api.get<CachedReviews>('/reviews/today') })
  const setDone = (key: string, done: boolean) =>
    qc.setQueryData<CachedReviews>(REVIEWS_KEY, (old) => old && { ...old, items: old.items.map((i) => (keyOf(i) === key ? { ...i, done } : i)) })
  const mark = useMutation({
    mutationFn: (v: { item: ReviewItem; done: boolean }) =>
      api.post('/reviews/mark', { disciplineId: v.item.disciplineId, classDate: v.item.classDate, step: v.item.step, done: v.done }),
    onMutate: async ({ item, done }) => {
      await qc.cancelQueries({ queryKey: REVIEWS_KEY })
      setDone(keyOf(item), done)
    },
    onError: (_err, { item, done }) => setDone(keyOf(item), !done),
  })

  const items = reviews.data?.items ?? []
  if (items.length === 0) return null
  const more = reviews.data?.more ?? 0
  const left = items.filter((i) => !i.done).length

  return (
    <section aria-labelledby="revisar" className="card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="revisar" className="flex items-center gap-2 text-xl">
          <BookOpenCheck size={20} className="text-gold-700" aria-hidden /> Revisar hoje
        </h2>
        <span className="text-sm text-ink-muted" aria-live="polite">
          {left === 0 ? 'Tudo revisado ✔' : `${left} de ${items.length}`}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-muted">Rever a aula 1 dia, 1 semana e 1 mês depois fixa muito mais do que reler tudo na véspera.</p>
      <ul className="mt-3 divide-y divide-line">
        {items.map((item) => {
          const key = keyOf(item)
          const checked = Boolean(item.done)
          const { weekday, day } = formatDayShort(item.classDate)
          return (
            <li key={key} className="flex gap-3 py-3">
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-emerald-700"
                checked={checked}
                disabled={mark.isPending && mark.variables && keyOf(mark.variables.item) === key}
                onChange={(e) => mark.mutate({ item, done: e.target.checked })}
                aria-label={`Revisado: ${item.disciplineShortName}, aula de ${weekday} ${day}`}
              />
              <div className={`min-w-0 flex-1 ${checked ? 'opacity-60' : ''}`}>
                <p className="flex flex-wrap items-center gap-x-2 font-semibold">
                  <span className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: item.color ?? 'currentColor' }} aria-hidden />
                  <span className={checked ? 'line-through' : ''}>{item.disciplineShortName}</span>
                  <span className="text-sm font-normal text-ink-muted">
                    aula de {weekday} {day} · {REVIEW_STEP_LABELS[item.step]}
                  </span>
                  {item.overdue && !checked && <span className="rounded bg-gold-100 px-1.5 text-xs font-semibold text-gold-700">atrasada</span>}
                </p>
                {item.summary && <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{item.summary}</p>}
                <Link to={`/aula?slot=${item.slotId}&data=${item.classDate}`} className="mt-1 inline-block text-sm font-semibold text-emerald-700 underline-offset-2 hover:underline dark:text-teal-300">
                  Ver aula
                </Link>
              </div>
            </li>
          )
        })}
      </ul>
      {more > 0 && <p className="mt-1 text-sm text-ink-muted">+ {more} {more === 1 ? 'outra revisão pendente' : 'outras revisões pendentes'} (aparecem quando estas forem marcadas).</p>}
      <FormError error={mark.error} />
    </section>
  )
}
