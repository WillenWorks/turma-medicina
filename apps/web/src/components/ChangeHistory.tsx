import { useQuery } from '@tanstack/react-query'
import { History } from 'lucide-react'
import { useState } from 'react'
import type { HistoryAction, HistoryEntityType, HistoryEntry } from '@turma/shared'
import { api } from '../lib/api'
import { formatDayShort, formatTime, localDateOf } from '../lib/dates'
import { ErrorState, Skeleton } from './States'

const ACTION_LABELS: Record<HistoryAction, string> = {
  created: 'criou',
  updated: 'alterou',
  deleted: 'apagou',
  restored: 'desfez a exclusão',
}

const when = (iso: string) => `${formatDayShort(localDateOf(iso)).day} ${formatTime(iso)}`

/** "Histórico" recolhível no detalhe do item (spec 0011); só busca quando a pessoa abre. */
export function ChangeHistory({ type, id }: { type: HistoryEntityType; id: string }) {
  const [open, setOpen] = useState(false)
  const q = useQuery({
    queryKey: ['history', type, id],
    queryFn: () => api.get<HistoryEntry[]>('/history', { type, id }),
    enabled: open,
  })

  return (
    <details className="group mt-3 border-t border-line pt-3" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-sm font-bold tracking-wide text-ink-muted uppercase">
        <History size={16} aria-hidden /> Histórico
        <span className="ml-auto text-xs font-normal normal-case group-open:hidden">mostrar</span>
      </summary>
      {q.isLoading && <Skeleton lines={2} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data && q.data.length === 0 && <p className="text-sm text-ink-muted">Sem registros (itens criados antes do histórico existir).</p>}
      {q.data && q.data.length > 0 && (
        <ol className="space-y-2 text-sm">
          {q.data.map((h) => (
            <li key={h.id}>
              <p>
                <strong>{h.userName}</strong> {ACTION_LABELS[h.action]} · <time dateTime={h.createdAt} className="text-ink-muted tabular-nums">{when(h.createdAt)}</time>
              </p>
              {h.changes.length > 0 && (
                <ul className="mt-0.5 space-y-0.5 border-l-2 border-line pl-3 text-ink-muted">
                  {h.changes.map((c) => (
                    <li key={c.field}>
                      <span className="font-semibold text-ink">{c.field}:</span> <span className="line-through decoration-ink-muted/60">{c.before ?? '—'}</span> → <span className="text-ink">{c.after ?? '—'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </details>
  )
}
