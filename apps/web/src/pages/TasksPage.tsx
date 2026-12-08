import { useQuery } from '@tanstack/react-query'
import { ListChecks, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { canPublish, type DisciplineResponse, type PaginationData, type TaskResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { TaskCard } from '../components/TaskCard'
import { TaskFormDialog } from '../components/TaskFormDialog'
import { api } from '../lib/api'

const FILTERS = [
  { value: 'pendentes', label: 'Pendentes' },
  { value: 'concluidas', label: 'Concluídas' },
  { value: 'todas', label: 'Todas' },
] as const
const PAGE_SIZE = 100

export function TasksPage() {
  const { data: me } = useMe()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('filtro') as (typeof FILTERS)[number]['value']) ?? 'pendentes'
  const disciplineId = params.get('disciplina') ?? undefined
  // Vindo da busca: rola até a tarefa e destaca.
  const focusId = params.get('tarefa')
  const [editing, setEditing] = useState<TaskResponse | null | 'new'>(null)
  const publisher = me ? canPublish(me.user.role) : false
  // Liderança começa vendo a turma toda; pode filtrar só a própria.
  const scope: 'mine' | 'all' = publisher && params.get('escopo') !== 'minha' ? 'all' : 'mine'

  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const tasks = useQuery({
    queryKey: ['tasks', filter, disciplineId, scope],
    queryFn: () => api.post<PaginationData<TaskResponse>>('/tasks/list', { filter, scope, disciplineId, offset: 0, limit: PAGE_SIZE }),
    placeholderData: (prev) => prev,
  })

  const focusLoaded = Boolean(focusId && tasks.data?.items.some((t) => t.id === focusId))
  useEffect(() => {
    if (focusLoaded) document.getElementById(`tarefa-${focusId}`)?.scrollIntoView({ block: 'center' })
  }, [focusLoaded, focusId])

  const set = (k: string, v?: string) =>
    setParams((p) => {
      if (v) p.set(k, v)
      else p.delete(k)
      return p
    })

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Tarefas</h1>
          <p className="text-ink-muted">Leituras, entregas e pendências passadas em aula.</p>
        </div>
        {publisher && (
          <button type="button" onClick={() => setEditing('new')} className="btn-primary">
            <Plus size={18} aria-hidden /> Nova tarefa
          </button>
        )}
      </header>

      <div className="mb-5 flex flex-wrap gap-2">
        {publisher && (
          <div role="tablist" aria-label="Quais turmas" className="flex rounded-lg bg-parchment p-1">
            {([
              ['all', 'Toda a turma'],
              ['mine', 'Minha turma'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                role="tab"
                type="button"
                aria-selected={scope === value}
                onClick={() => set('escopo', value === 'mine' ? 'minha' : undefined)}
                className={`btn min-h-10 text-sm ${scope === value ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div role="tablist" aria-label="Filtro" className="flex rounded-lg bg-parchment p-1">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              role="tab"
              type="button"
              aria-selected={filter === f.value}
              onClick={() => set('filtro', f.value === 'pendentes' ? undefined : f.value)}
              className={`btn min-h-10 text-sm ${filter === f.value ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <label className="sr-only" htmlFor="tasks-disc">Disciplina</label>
        <select id="tasks-disc" className="field w-auto" value={disciplineId ?? ''} onChange={(e) => set('disciplina', e.target.value || undefined)}>
          <option value="">Todas as disciplinas</option>
          {disciplines.data?.map((d) => (
            <option key={d.id} value={d.id}>{d.shortName}</option>
          ))}
        </select>
      </div>

      {tasks.isLoading && <Skeleton lines={4} />}
      {tasks.isError && <ErrorState error={tasks.error} onRetry={() => void tasks.refetch()} />}
      {tasks.data && tasks.data.items.length === 0 && (
        <EmptyState title={filter === 'pendentes' ? 'Nada pendente por aqui' : 'Nenhuma tarefa'} icon={<ListChecks size={28} />}>
          {filter === 'pendentes' ? 'Quando a líder publicar uma tarefa da sua turma, ela aparece aqui.' : null}
        </EmptyState>
      )}
      <ul className="grid gap-3 lg:grid-cols-2">
        {tasks.data?.items.map((t) => (
          <li key={t.id} id={`tarefa-${t.id}`} className={t.id === focusId ? 'rounded-[var(--radius-card)] ring-3 ring-gold-500' : ''}>
            <TaskCard task={t} canManage={publisher} onEdit={() => setEditing(t)} />
          </li>
        ))}
      </ul>

      {editing && <TaskFormDialog task={editing === 'new' ? null : editing} preset={disciplineId ? { disciplineId } : undefined} onClose={() => setEditing(null)} />}
    </div>
  )
}
