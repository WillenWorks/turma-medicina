import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ShieldAlert, Trash2 } from 'lucide-react'
import { canPublish, type WallReportItem } from '@turma/shared'
import { WALL_REPORT_REASON_LABELS } from '@turma/shared/schemas'
import { useMe } from '../auth/useMe'
import { FormError } from '../components/Dialog'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { AttachmentList } from '../components/wall/Attachments'
import { api } from '../lib/api'
import { titleCase } from '../lib/format'
import { timeAgo } from '../lib/wall'

const KEY = ['wall-reports']
const reasonLabel = (r: string) =>
  r
    .split(', ')
    .map((x) => WALL_REPORT_REASON_LABELS[x as keyof typeof WALL_REPORT_REASON_LABELS] ?? x)
    .join(' · ')

/** Liderança: só os itens denunciados do mural (spec 0018). Nada mais dos murais aparece aqui. */
export function WallReportsPage() {
  const { data: me } = useMe()
  const allowed = me ? canPublish(me.user.role) : false
  const q = useQuery({ queryKey: KEY, queryFn: () => api.get<WallReportItem[]>('/admin/wall-reports'), enabled: allowed })
  if (!allowed) return <p className="card p-4">Só a liderança da turma acessa as denúncias.</p>

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl md:text-4xl">Denúncias do mural</h1>
      <p className="mt-1 mb-6 text-ink-muted">
        Itens denunciados ficam ocultos para o grupo até você decidir. Restaurar devolve ao mural; remover apaga (excluído de vez em 30 dias). A
        pessoa que postou é avisada da decisão.
      </p>
      {q.isLoading && <Skeleton lines={3} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title="Nenhuma denúncia pendente." icon={<ShieldAlert size={28} />} />}
      <ul className="space-y-4">
        {q.data?.map((r) => (
          <ReportCard key={r.id} report={r} />
        ))}
      </ul>
    </div>
  )
}

function ReportCard({ report: r }: { report: WallReportItem }) {
  const qc = useQueryClient()
  const resolve = useMutation({
    mutationFn: (action: 'restaurar' | 'remover') => api.post('/admin/wall-reports/resolve', { action }, { id: r.id }),
    onSettled: () => qc.invalidateQueries({ queryKey: KEY }),
  })
  return (
    <li className="card p-4">
      <p className="text-sm text-ink-muted">
        {r.spaceName} · {titleCase(r.authorName)} · denunciado {timeAgo(r.reportedAt)}
        {r.reporterCount > 1 ? ` por ${r.reporterCount} pessoas` : ''}
      </p>
      <p className="mt-1 font-semibold text-gold-700">{reasonLabel(r.reason)}</p>
      {r.note && <p className="text-sm">Detalhe: {r.note}</p>}
      {r.body && <blockquote className="mt-2 rounded-lg bg-parchment px-3 py-2 break-words whitespace-pre-wrap">{r.body}</blockquote>}
      <AttachmentList items={r.attachments ?? []} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={resolve.isPending} onClick={() => resolve.mutate('restaurar')} className="btn-ghost border border-line">
          <Check size={16} aria-hidden /> Restaurar
        </button>
        <button
          type="button"
          disabled={resolve.isPending}
          onClick={() => window.confirm('Remover a postagem do mural?') && resolve.mutate('remover')}
          className="btn-primary"
        >
          <Trash2 size={16} aria-hidden /> Remover
        </button>
      </div>
      <FormError error={resolve.error} />
    </li>
  )
}
