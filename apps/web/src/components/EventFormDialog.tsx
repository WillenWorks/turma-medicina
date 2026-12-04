import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  APP_TIMEZONE,
  canPublish,
  EVENT_TYPE_LABELS,
  EVENT_TYPES,
  localToUtc,
  PERSONAL_EVENT_TYPES,
  type DisciplineResponse,
  type EventType,
  type GroupResponse,
  type Role,
  type Visibility,
} from '@turma/shared'
import { api, ApiError } from '../lib/api'

interface Props {
  open: boolean
  onClose: () => void
  role: Role
  defaultDate: string
}

export function EventFormDialog({ open, onClose, role, defaultDate }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const qc = useQueryClient()
  const publisher = canPublish(role)
  const [visibility, setVisibility] = useState<Visibility>(publisher ? 'turma' : 'pessoal')
  const [allDay, setAllDay] = useState(false)
  const types: readonly EventType[] = visibility === 'turma' ? EVENT_TYPES : PERSONAL_EVENT_TYPES

  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines'), enabled: open })
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups'), enabled: open && publisher })

  const create = useMutation({
    mutationFn: (body: unknown) => api.post<{ id: string }>('/events/create', body),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['agenda'] })
      onClose()
    },
  })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const date = String(f.get('date'))
    const start = allDay ? '00:00' : String(f.get('start'))
    const end = String(f.get('end') || '')
    create.mutate({
      type: f.get('type'),
      title: f.get('title'),
      description: f.get('description') || null,
      startsAt: localToUtc(date, start, APP_TIMEZONE).toISOString(),
      endsAt: !allDay && end ? localToUtc(date, end, APP_TIMEZONE).toISOString() : null,
      allDay,
      disciplineId: f.get('disciplineId') || null,
      groupId: visibility === 'turma' ? f.get('groupId') || null : null,
      visibility,
    })
  }

  const fieldError = (field: string) =>
    create.error instanceof ApiError ? create.error.details.find((d) => d.field === field)?.message : undefined

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="event-form-title"
      className="m-auto w-[min(100%-2rem,32rem)] rounded-2xl p-0 backdrop:bg-emerald-950/60"
    >
      <form onSubmit={submit} className="max-h-[85dvh] overflow-y-auto p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="event-form-title" className="text-2xl">
            {visibility === 'turma' ? 'Publicar na agenda' : 'Novo compromisso pessoal'}
          </h2>
          <button type="button" onClick={onClose} className="btn-ghost px-2" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>

        {publisher && (
          <fieldset className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-parchment p-1">
            <legend className="sr-only">Para quem</legend>
            {(['turma', 'pessoal'] as const).map((v) => (
              <label key={v} className={`btn cursor-pointer text-sm ${visibility === v ? 'bg-white text-emerald-800 shadow' : 'text-ink-muted'}`}>
                <input type="radio" name="visibility" value={v} checked={visibility === v} onChange={() => setVisibility(v)} className="sr-only" />
                {v === 'turma' ? 'Para a turma' : 'Só para mim'}
              </label>
            ))}
          </fieldset>
        )}

        <div className="grid gap-3">
          <div>
            <label className="label" htmlFor="ev-type">Tipo</label>
            <select id="ev-type" name="type" className="field" defaultValue={types[0]}>
              {types.map((t) => (
                <option key={t} value={t}>{EVENT_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ev-title">Título</label>
            <input id="ev-title" name="title" required maxLength={200} className="field" placeholder="Ex.: Revisar membro superior" />
            {fieldError('title') && <p className="mt-1 text-sm text-danger">{fieldError('title')}</p>}
          </div>
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <div>
              <label className="label" htmlFor="ev-date">Data</label>
              <input id="ev-date" name="date" type="date" required defaultValue={defaultDate} className="field" />
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-5 accent-emerald-700" />
              Dia todo
            </label>
          </div>
          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="ev-start">Início</label>
                <input id="ev-start" name="start" type="time" required defaultValue="19:00" className="field" />
              </div>
              <div>
                <label className="label" htmlFor="ev-end">Fim (opcional)</label>
                <input id="ev-end" name="end" type="time" className="field" />
              </div>
            </div>
          )}
          <div>
            <label className="label" htmlFor="ev-discipline">Disciplina</label>
            <select id="ev-discipline" name="disciplineId" className="field" defaultValue="">
              <option value="">— Nenhuma —</option>
              {disciplines.data?.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          {visibility === 'turma' && (
            <div>
              <label className="label" htmlFor="ev-group">Turma</label>
              <select id="ev-group" name="groupId" className="field" defaultValue="">
                <option value="">Todo o período</option>
                {groups.data
                  ?.filter((g) => g.kind !== 'periodo')
                  .map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
              </select>
            </div>
          )}
          <div>
            <label className="label" htmlFor="ev-desc">Detalhes</label>
            <textarea id="ev-desc" name="description" rows={3} maxLength={5000} className="field py-2" placeholder="Conteúdo, capítulos, links…" />
          </div>
        </div>

        {create.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {create.error.message}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={create.isPending} className="btn-primary">
            {create.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
