import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { NotebookPen, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { SessionDetailResponse, SessionNotesResponse, TaskResponse } from '@turma/shared'
import { api } from '../lib/api'
import { FormError } from './Dialog'
import { AddMaterialButton, MaterialList } from './Materials'
import { TaskCard } from './TaskCard'
import { TaskFormDialog } from './TaskFormDialog'

/** "O que foi feito" + pendências + materiais de uma aula. */
export function SessionNotes({ session: s }: { session: SessionDetailResponse }) {
  const qc = useQueryClient()
  const key = ['session-notes', s.slotId, s.sessionDate]
  const notes = useQuery({ queryKey: key, queryFn: () => api.get<SessionNotesResponse>('/sessions/notes', { slotId: s.slotId, date: s.sessionDate }) })
  const [editingLog, setEditingLog] = useState(false)
  const [taskForm, setTaskForm] = useState<TaskResponse | null | 'new'>(null)
  const canManage = s.canManageSession
  const hasDiscipline = Boolean(s.disciplineId)

  const saveLog = useMutation({
    mutationFn: (summary: string) => api.post('/class-logs/upsert', { slotId: s.slotId, date: s.sessionDate, summary }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: key })
      setEditingLog(false)
    },
  })

  if (!hasDiscipline) return null
  const log = notes.data?.log
  const tasks = notes.data?.tasks ?? []
  const materials = notes.data?.materials ?? []

  function submitLog(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    saveLog.mutate(String(new FormData(e.currentTarget).get('summary')))
  }

  return (
    <section aria-labelledby="diario" className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <div className="card p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="diario" className="flex items-center gap-2 text-2xl">
            <NotebookPen size={22} className="text-gold-700" aria-hidden /> O que foi feito
          </h2>
          {canManage && !editingLog && (
            <button type="button" onClick={() => setEditingLog(true)} className="btn-ghost border border-line text-sm">
              {log ? 'Editar' : 'Escrever'}
            </button>
          )}
        </div>
        {editingLog ? (
          <form onSubmit={submitLog} className="mt-3">
            <label className="sr-only" htmlFor="log-summary">Resumo da aula</label>
            <textarea
              id="log-summary"
              name="summary"
              required
              rows={6}
              maxLength={10000}
              defaultValue={log?.summary ?? ''}
              className="field py-2"
              placeholder="Conteúdo dado, capítulos, o que o professor pediu…"
            />
            <FormError error={saveLog.error} />
            <div className="mt-2 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingLog(false)} className="btn-ghost">Cancelar</button>
              <button type="submit" disabled={saveLog.isPending} className="btn-primary">{saveLog.isPending ? 'Salvando…' : 'Salvar'}</button>
            </div>
          </form>
        ) : log ? (
          <>
            <p className="mt-2 whitespace-pre-line">{log.summary}</p>
            <p className="mt-2 text-xs text-ink-muted">
              Atualizado por {log.updatedByName ?? '—'} em {new Date(log.updatedAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-muted">Ainda não registrado.</p>
        )}

        <div className="mt-4 border-t border-line pt-3">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-sans text-sm font-bold tracking-wide text-ink-muted uppercase">Materiais</h3>
            {canManage && <AddMaterialButton target={{ slotId: s.slotId, sessionDate: s.sessionDate }} />}
          </div>
          {materials.length ? <MaterialList materials={materials} canManage={canManage} /> : <p className="text-sm text-ink-muted">Nenhum material anexado.</p>}
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-2xl">Pendências desta aula</h2>
          {canManage && (
            <button type="button" onClick={() => setTaskForm('new')} className="btn-ghost border border-line text-sm">
              <Plus size={16} aria-hidden /> Tarefa
            </button>
          )}
        </div>
        {tasks.length === 0 ? (
          <p className="text-sm text-ink-muted">Nenhuma pendência registrada.</p>
        ) : (
          <ul className="space-y-3">
            {tasks.map((t) => (
              <li key={t.id}>
                <TaskCard task={t} canManage={canManage} onEdit={() => setTaskForm(t)} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {taskForm && (
        <TaskFormDialog task={taskForm === 'new' ? null : taskForm} preset={{ slotId: s.slotId, sessionDate: s.sessionDate }} onClose={() => setTaskForm(null)} />
      )}
    </section>
  )
}
