import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { canPublish, type DisciplineDetailResponse, type TaskResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { AddMaterialButton, MaterialList } from '../components/Materials'
import { ProfessorContactById } from '../components/ProfessorContact'
import { ErrorState, Skeleton } from '../components/States'
import { TaskCard } from '../components/TaskCard'
import { TaskFormDialog } from '../components/TaskFormDialog'
import { api } from '../lib/api'
import { formatDayLong } from '../lib/dates'

export function DisciplineDetailPage() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const { data: me } = useMe()
  const canManage = me ? canPublish(me.user.role) : false
  const [taskForm, setTaskForm] = useState<TaskResponse | null | 'new'>(null)
  const q = useQuery({ queryKey: ['discipline', id], queryFn: () => api.get<DisciplineDetailResponse>('/disciplines/detail', { id }), enabled: Boolean(id) })

  if (q.isLoading) return <Skeleton lines={5} />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const d = q.data
  if (!d) return null
  const pending = d.tasks.filter((t) => !t.done)
  const done = d.tasks.filter((t) => t.done)

  return (
    <div className="space-y-6">
      <Link to="/disciplinas" className="btn-ghost -ml-4 text-sm">
        <ArrowLeft size={18} aria-hidden /> Disciplinas
      </Link>
      <header className="card overflow-hidden">
        <div className="h-2" style={{ backgroundColor: d.color }} aria-hidden />
        <div className="p-5">
          <p className="text-xs font-bold tracking-wider text-ink-muted">{d.code}</p>
          <h1 className="text-3xl md:text-4xl">{d.name}</h1>
          <ul className="mt-3 space-y-2">
            {d.professors.map((p) => (
              <li key={`${p.id}-${p.groupCode}`} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm">
                  {p.name}
                  {p.groupCode && <span className="text-ink-muted"> ({p.groupCode})</span>}
                </span>
                <ProfessorContactById id={p.id} disciplineName={d.name} compact />
              </li>
            ))}
          </ul>
          <Link to="/professores" className="mt-2 inline-block text-sm font-semibold text-brand underline">Todos os professores</Link>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section aria-labelledby="diarios">
          <h2 id="diarios" className="mb-3 text-2xl">Diário das aulas</h2>
          {d.logs.length === 0 ? (
            <p className="text-sm text-ink-muted">Nenhuma aula registrada ainda. O diário é preenchido na página de cada aula.</p>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-gold-300 pl-5">
              {d.logs.map((log) => (
                <li key={log.id} className="relative">
                  <span className="absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-surface bg-gold-500" aria-hidden />
                  <p className="text-xs font-bold tracking-wide text-gold-700 uppercase first-letter:uppercase">{formatDayLong(log.classDate)}</p>
                  <p className="mt-0.5 whitespace-pre-line">{log.summary}</p>
                  {log.slotId && (
                    <Link to={`/aula?slot=${log.slotId}&data=${log.classDate}`} className="btn-ghost -ml-4 min-h-9 text-sm">
                      Abrir aula <ChevronRight size={14} aria-hidden />
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="space-y-6">
          <section aria-labelledby="mats">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="mats" className="text-2xl">Materiais</h2>
              {canManage && <AddMaterialButton target={{ disciplineId: d.id }} />}
            </div>
            {d.materials.length ? <MaterialList materials={d.materials} canManage={canManage} grouped /> : <p className="text-sm text-ink-muted">Nenhum material ainda.</p>}
          </section>

          <section aria-labelledby="tarefas">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="tarefas" className="text-2xl">Tarefas</h2>
              {canManage && (
                <button type="button" onClick={() => setTaskForm('new')} className="btn-ghost border border-line text-sm">
                  <Plus size={16} aria-hidden /> Tarefa
                </button>
              )}
            </div>
            {d.tasks.length === 0 && <p className="text-sm text-ink-muted">Nenhuma tarefa.</p>}
            <ul className="space-y-3">
              {[...pending, ...done].map((t) => (
                <li key={t.id}>
                  <TaskCard task={t} canManage={canManage} onEdit={() => setTaskForm(t)} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {taskForm && <TaskFormDialog task={taskForm === 'new' ? null : taskForm} preset={{ disciplineId: d.id }} onClose={() => setTaskForm(null)} />}
    </div>
  )
}
