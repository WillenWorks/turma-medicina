import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { APP_TIMEZONE, localDateInZone, localToUtc, type DisciplineResponse, type GroupResponse, type TaskResponse } from '@turma/shared'
import { api } from '../lib/api'
import { formatTime } from '../lib/dates'
import { Dialog, FormError } from './Dialog'
import { NotifyOptions, useNotifyChoice } from './NotifyOptions'

interface Props {
  task?: TaskResponse | null
  /** Valores fixos quando a tarefa nasce de uma aula ou disciplina. */
  preset?: { slotId?: string; sessionDate?: string; disciplineId?: string }
  /** Duplicar: começa preenchida com esta tarefa (sem a aula de origem), mas salva como nova. */
  template?: TaskResponse | null
  onClose: () => void
}

export function TaskFormDialog({ task, preset, template, onClose }: Props) {
  const qc = useQueryClient()
  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const fromClass = Boolean(preset?.slotId ?? task?.slotId)
  const source = task ?? template

  const originalDue = {
    date: source?.dueAt ? localDateInZone(new Date(source.dueAt), APP_TIMEZONE) : '',
    time: source?.dueAt ? formatTime(source.dueAt) : '23:59',
  }
  const [dueDate, setDueDate] = useState(originalDue.date)
  const [dueTime, setDueTime] = useState(originalDue.time)
  const dueChanged = dueDate !== originalDue.date || (dueDate !== '' && dueTime !== originalDue.time)
  // Tarefa: avisa no site ao criar; e-mail só se quem publica marcar.
  const choice = useNotifyChoice(!task || dueChanged, false)

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => (task ? api.post('/tasks/update', body, { id: task.id }) : api.post('/tasks/create', body)),
    onSuccess: async () => {
      await qc.invalidateQueries()
      onClose()
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const opt = (k: string) => String(f.get(k) ?? '') || null
    save.mutate({
      title: f.get('title'),
      description: opt('description'),
      dueAt: dueDate ? localToUtc(dueDate, dueTime || '23:59', APP_TIMEZONE).toISOString() : null,
      disciplineId: opt('disciplineId'),
      groupId: opt('groupId'),
      slotId: preset?.slotId ?? task?.slotId ?? null,
      sessionDate: preset?.sessionDate ?? task?.sessionDate ?? null,
      notify: choice.notify,
      sendEmail: choice.email,
    })
  }


  return (
    <Dialog open onClose={onClose} title={task ? 'Editar tarefa' : template ? 'Duplicar tarefa' : 'Nova tarefa'}>
      <form onSubmit={submit} className="grid gap-3">
        {template && (
          <p className="rounded-lg bg-gold-100 px-3 py-2 text-sm">
            Cópia de “{template.title}”. Troque o <strong>prazo</strong> e a <strong>turma</strong> antes de salvar.
          </p>
        )}
        <div>
          <label className="label" htmlFor="tk-title">O que fazer</label>
          <input id="tk-title" name="title" required maxLength={200} defaultValue={source?.title} className="field" placeholder="Ex.: Ler Moore cap. 3 — plexo braquial" />
        </div>
        <div className="grid grid-cols-[1fr_8rem] gap-3">
          <div>
            <label className="label" htmlFor="tk-date">Prazo (opcional)</label>
            <input id="tk-date" name="dueDate" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="field" />
          </div>
          <div>
            <label className="label" htmlFor="tk-time">Hora</label>
            <input id="tk-time" name="dueTime" type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} className="field" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="tk-disc">Disciplina</label>
          <select key={disciplines.data ? 'ok' : 'loading'} id="tk-disc" name="disciplineId" className="field" defaultValue={source?.disciplineId ?? preset?.disciplineId ?? ''}>
            <option value="">{fromClass ? 'A da aula' : '— Geral —'}</option>
            {disciplines.data?.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tk-group">Para quem</label>
          <select key={groups.data ? 'ok' : 'loading'} id="tk-group" name="groupId" className="field" defaultValue={source?.groupId ?? ""}>
            <option value="">{fromClass ? 'Quem participa da aula' : 'Todos (A e B)'}</option>
            {groups.data
              ?.filter((g) => g.kind !== 'periodo')
              .map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="tk-desc">Detalhes</label>
          <textarea id="tk-desc" name="description" rows={3} maxLength={5000} defaultValue={source?.description ?? ''} className="field py-2" />
        </div>
        <NotifyOptions choice={choice} editing={Boolean(task)} dateChanged={dueChanged} dateLabel="prazo" />
        <FormError error={save.error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialog>
  )
}
