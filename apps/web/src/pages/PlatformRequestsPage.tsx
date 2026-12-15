import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2 } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { api } from '../lib/api'

/** Fila de pedidos de turma (spec 0023): só o dono da plataforma, só no endereço da plataforma. */

interface CohortRequestItem {
  id: string
  email: string
  name: string
  institution: string
  course: string
  cohortName: string
  slug: string
  url: string
  termLabel: string
  termStartsOn: string
  groups: string[]
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
  decidedAt: string | null
  rejectReason: string | null
}

const KEY = ['platform-requests']
const STATUS_LABEL = { pending: 'Aguardando', approved: 'Aprovado', rejected: 'Recusado' } as const

export function usePlatformAdmin() {
  const q = useQuery({
    queryKey: ['platform-admin'],
    queryFn: () => api.get<{ platformAdmin: boolean }>('/platform/requests/me'),
    retry: false,
    staleTime: Infinity,
  })
  return q.data?.platformAdmin === true
}

export function PlatformRequestsPage() {
  const isAdmin = usePlatformAdmin()
  const q = useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.post<{ items: CohortRequestItem[] }>('/platform/requests/list', {})).items,
    enabled: isAdmin,
  })
  if (!isAdmin) return <p className="card p-4">Só o responsável pela plataforma vê os pedidos de turma.</p>

  return (
    <div className="max-w-2xl">
      <h1 className="text-3xl md:text-4xl">Pedidos de turma</h1>
      <p className="mt-1 mb-6 text-ink-muted">
        Aprovar cria a turma em piloto, com o período e as subturmas do pedido, e o líder já entra como líder. Depois rode a ação
        "ativar-turma" para o endereço ganhar certificado.
      </p>
      {q.isLoading && <Skeleton lines={3} />}
      {q.isError && <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
      {q.data?.length === 0 && <EmptyState title="Nenhum pedido ainda." icon={<Building2 size={28} />} />}
      <ul className="space-y-4">
        {q.data?.map((r) => (
          <RequestCard key={r.id} item={r} />
        ))}
      </ul>
    </div>
  )
}

function RequestCard({ item }: { item: CohortRequestItem }) {
  const qc = useQueryClient()
  const [reason, setReason] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const approve = useMutation({
    mutationFn: () => api.post<{ url: string }>('/platform/requests/approve', {}, { id: item.id }),
    onSuccess: (r) => {
      setResult(`Turma criada: ${r.url}`)
      void qc.invalidateQueries({ queryKey: KEY })
    },
  })
  const reject = useMutation({
    mutationFn: () => api.post('/platform/requests/reject', { reason }, { id: item.id }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  })
  const error = approve.error ?? reject.error

  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-brand-strong">{item.cohortName}</p>
          <p className="text-sm text-ink-muted">
            {item.institution} · {item.course} · {item.termLabel} (início {item.termStartsOn})
          </p>
        </div>
        <span className="rounded-full bg-gold-100 px-2 py-0.5 text-xs font-semibold">{STATUS_LABEL[item.status]}</span>
      </div>
      <p className="mt-2 text-sm">
        {item.name} · {item.email}
      </p>
      <p className="text-sm">
        Endereço: <strong>{item.url.replace('https://', '')}</strong> · Subturmas: {item.groups.join(', ')}
      </p>
      {item.rejectReason && <p className="mt-1 text-sm text-ink-muted">Motivo: {item.rejectReason}</p>}
      {result && <p className="mt-2 text-sm font-semibold text-brand">{result}</p>}
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {error instanceof Error ? error.message : 'Não foi possível concluir.'}
        </p>
      )}
      {item.status === 'pending' && (
        <div className="mt-3 grid gap-2">
          <button type="button" className="btn-primary" disabled={approve.isPending || reject.isPending} onClick={() => approve.mutate()}>
            {approve.isPending ? 'Criando a turma…' : 'Aprovar e criar a turma'}
          </button>
          <label htmlFor={`reason-${item.id}`} className="sr-only">
            Motivo da recusa
          </label>
          <input
            id={`reason-${item.id}`}
            className="field"
            placeholder="Motivo da recusa (vai no e-mail)"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button type="button" className="btn-ghost border border-line" disabled={approve.isPending || reject.isPending} onClick={() => reject.mutate()}>
            Recusar
          </button>
        </div>
      )}
    </li>
  )
}
