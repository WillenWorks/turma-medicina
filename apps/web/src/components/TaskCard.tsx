import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Copy, MessageCircle, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { TaskResponse } from '@turma/shared'
import { api } from '../lib/api'
import { daysUntil, formatDayShort, formatTime, localDateOf } from '../lib/dates'
import { useOnline } from '../lib/offline-cache'
import { useUndoableDelete } from '../lib/useUndoableDelete'
import { ChangeHistory } from './ChangeHistory'
import { CommentThread } from './CommentThread'
import { TaskFormDialog } from './TaskFormDialog'
import { WhatsAppButton } from './WhatsAppButton'
import { MaterialList } from './Materials'

function dueLabel(dueAt: string, done: boolean) {
  const n = daysUntil(dueAt)
  const { weekday, day } = formatDayShort(localDateOf(dueAt))
  const when = `${weekday} ${day}, ${formatTime(dueAt)}`
  if (done) return { text: `Prazo: ${when}`, tone: 'text-ink-muted' }
  if (n < 0) return { text: `Atrasada · ${when}`, tone: 'text-danger font-semibold' }
  if (n === 0) return { text: `Hoje · ${formatTime(dueAt)}`, tone: 'text-gold-700 font-semibold' }
  if (n === 1) return { text: `Amanhã · ${formatTime(dueAt)}`, tone: 'text-gold-700 font-semibold' }
  return { text: `${when} · em ${n} dias`, tone: 'text-ink-muted' }
}

export function TaskCard({ task, canManage = false, onEdit }: { task: TaskResponse; canManage?: boolean; onEdit?: () => void }) {
  const qc = useQueryClient()
  const [showComments, setShowComments] = useState(false)
  const online = useOnline()
  // Atualização otimista: o check muda na hora; se a API falhar, os dados voltam no refetch.
  const toggle = useMutation({
    mutationFn: (done: boolean) => api.post('/tasks/complete', { done }, { id: task.id }),
    onMutate: (done) => {
      qc.setQueriesData<unknown>({ queryKey: ['tasks'] }, (old: unknown) => patchTask(old, task.id, done))
    },
    onSettled: () => qc.invalidateQueries({ predicate: (q) => ['tasks', 'session-notes', 'discipline'].includes(String(q.queryKey[0])) }),
  })
  const remove = useUndoableDelete('tasks')
  const [duplicating, setDuplicating] = useState(false)

  const due = task.dueAt ? dueLabel(task.dueAt, task.done) : null
  const pct = task.audienceCount ? Math.round((task.completedCount / task.audienceCount) * 100) : 0
  const color = task.color ?? 'var(--color-teal-500)'

  return (
    <article className={`card relative overflow-hidden pl-4 ${task.done ? 'bg-parchment/50' : ''}`}>
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: color }} aria-hidden />
      <div className="flex gap-3 p-3 pl-0">
        <button
          type="button"
          role="checkbox"
          aria-checked={task.done}
          aria-label={task.done ? `Desmarcar "${task.title}"` : `Marcar "${task.title}" como feita`}
          onClick={() => toggle.mutate(!task.done)}
          disabled={!online}
          title={online ? undefined : 'Sem conexão'}
          className={`mt-0.5 flex size-11 disabled:cursor-not-allowed disabled:opacity-60 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            task.done ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-line bg-surface text-transparent hover:border-teal-500'
          }`}
        >
          <Check size={22} strokeWidth={3} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold tracking-wide uppercase" style={{ color }}>
            {task.disciplineShortName ?? 'Geral'}
            {task.groupCode && <span className="rounded-full bg-teal-100 px-2 text-[11px] leading-5 text-brand normal-case">Turma {task.groupCode}</span>}
          </p>
          <h3 className={`font-sans text-base font-semibold break-words ${task.done ? 'text-ink-muted line-through' : 'text-ink'}`}>{task.title}</h3>
          {due && <p className={`text-sm ${due.tone}`}>{due.text}</p>}
          {task.description && <p className="mt-1 text-sm whitespace-pre-line text-ink">{task.description}</p>}
          {task.materials.length > 0 && (
            <div className="mt-2">
              <MaterialList materials={task.materials} canManage={canManage} />
            </div>
          )}
          <div className="mt-2 flex items-center gap-2" title={`${task.completedCount} de ${task.audienceCount} concluíram`}>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-parchment" aria-hidden>
              <div className="h-full rounded-full bg-teal-500" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-ink-muted tabular-nums">
              {task.completedCount}/{task.audienceCount} concluíram
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setShowComments((v) => !v)}
              aria-expanded={showComments}
              className="btn-ghost -ml-4 min-h-9 text-sm"
            >
              <MessageCircle size={16} aria-hidden />
              {task.commentCount > 0 ? task.commentCount : null} {task.commentCount === 1 ? 'comentário' : 'comentários'}
            </button>
            <WhatsAppButton compact title={`Tarefa: ${task.title}`} when={due ? due.text : null} body={task.description} path="/tarefas" />
            {task.slotId && task.sessionDate && (
              <Link to={`/aula?slot=${task.slotId}&data=${task.sessionDate}`} className="btn-ghost min-h-9 text-sm">
                Aula de {task.sessionDate.split('-').reverse().slice(0, 2).join('/')} <ChevronRight size={14} aria-hidden />
              </Link>
            )}
            {canManage && (
              <span className="ml-auto flex">
                <button type="button" onClick={() => setDuplicating(true)} className="btn-ghost min-h-9 px-2" aria-label="Duplicar tarefa" title="Duplicar">
                  <Copy size={16} />
                </button>
                {onEdit && (
                  <button type="button" onClick={onEdit} className="btn-ghost min-h-9 px-2" aria-label="Editar tarefa">
                    <Pencil size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.confirm(`Apagar a tarefa "${task.title}"?`) && remove.mutate({ id: task.id, label: `Tarefa apagada: ${task.title}` })}
                  className="btn-ghost min-h-9 px-2 text-danger"
                  aria-label="Apagar tarefa"
                >
                  <Trash2 size={16} />
                </button>
              </span>
            )}
          </div>
          {showComments && (
            <div className="mt-2 border-t border-line pt-3">
              <CommentThread targetType="task" targetId={task.id} placeholder="Dúvida sobre esta tarefa?" />
              <ChangeHistory type="task" id={task.id} />
            </div>
          )}
          {duplicating && <TaskFormDialog template={task} onClose={() => setDuplicating(false)} />}
        </div>
      </div>
    </article>
  )
}

function patchTask(old: unknown, id: string, done: boolean): unknown {
  const data = old as { items?: TaskResponse[] } | undefined
  if (!data?.items) return old
  return {
    ...data,
    items: data.items.map((t) => (t.id === id ? { ...t, done, completedCount: t.completedCount + (done === t.done ? 0 : done ? 1 : -1) } : t)),
  }
}
