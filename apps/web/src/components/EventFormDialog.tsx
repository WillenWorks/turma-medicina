import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import {
  APP_TIMEZONE,
  canPublish,
  emailByDefault,
  EVENT_TYPE_LABELS,
  EVENT_TYPES,
  localToUtc,
  PERSONAL_EVENT_TYPES,
  type AgendaItem,
  type DisciplineResponse,
  type EventType,
  type GroupResponse,
  type Role,
  type Visibility,
  type WearItem,
} from '@turma/shared'
import { api, ApiError } from '../lib/api'
import { formatTime, localDateOf } from '../lib/dates'
import { Dialog } from './Dialog'
import { NotifyOptions, useNotifyChoice } from './NotifyOptions'
import { WearItemsFieldset } from './WearItems'

interface Props {
  onClose: () => void
  role: Role
  defaultDate: string
  /** Evento a editar; ausente = criar. */
  event?: AgendaItem | null
  /** Duplicar: começa preenchido com este evento, mas salva como novo. */
  template?: AgendaItem | null
  onSaved?: () => void
}

const DEFAULT_START = '19:00'

export function EventFormDialog({ onClose, role, defaultDate, event, template, onSaved }: Props) {
  const qc = useQueryClient()
  const editing = Boolean(event)
  // Valores iniciais: do evento em edição ou do modelo (duplicar).
  const source = event ?? template
  const publisher = canPublish(role)
  const [visibility, setVisibility] = useState<Visibility>(source?.visibility ?? (publisher ? 'turma' : 'pessoal'))
  const types: readonly EventType[] = visibility === 'turma' ? EVENT_TYPES : PERSONAL_EVENT_TYPES

  // Valores originais (edição) para saber se a data mudou e sugerir o aviso.
  const original = {
    date: source ? localDateOf(source.startsAt) : defaultDate,
    start: source && !source.allDay ? formatTime(source.startsAt) : DEFAULT_START,
    allDay: source?.allDay ?? false,
  }
  const [type, setType] = useState<EventType>((source?.type as EventType | undefined) ?? types[0] ?? 'evento')
  const [date, setDate] = useState(original.date)
  const [start, setStart] = useState(original.start)
  const [allDay, setAllDay] = useState(original.allDay)

  const [wearItems, setWearItems] = useState<WearItem[]>(source?.wearItems ?? [])

  const dateChanged = date !== original.date || allDay !== original.allDay || (!allDay && start !== original.start)
  const choice = useNotifyChoice(!editing || dateChanged, emailByDefault(type))

  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups'), enabled: publisher })

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      event ? api.post<{ id: string }>('/events/update', body, { id: event.id }) : api.post<{ id: string }>('/events/create', body),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['agenda'] })
      onSaved?.()
      onClose()
    },
  })

  function changeVisibility(v: Visibility) {
    setVisibility(v)
    const allowed = v === 'turma' ? EVENT_TYPES : PERSONAL_EVENT_TYPES
    if (!allowed.includes(type)) setType(allowed[0] ?? 'estudo')
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const end = String(f.get('end') || '')
    const forTurma = visibility === 'turma'
    save.mutate({
      type,
      title: f.get('title'),
      description: f.get('description') || null,
      startsAt: localToUtc(date, allDay ? '00:00' : start, APP_TIMEZONE).toISOString(),
      endsAt: !allDay && end ? localToUtc(date, end, APP_TIMEZONE).toISOString() : null,
      allDay,
      disciplineId: f.get('disciplineId') || null,
      groupId: forTurma ? f.get('groupId') || null : null,
      wearItems: forTurma && wearItems.length ? wearItems : null,
      ...(editing ? {} : { visibility }),
      notify: forTurma && choice.notify,
      sendEmail: forTurma && choice.email,
    })
  }

  const fieldError = (field: string) => (save.error instanceof ApiError ? save.error.details.find((d) => d.field === field)?.message : undefined)

  // key nos selects abaixo: o valor inicial só "pega" depois que as opções carregam.
  const title = event
    ? `Editar ${EVENT_TYPE_LABELS[event.type as EventType].toLowerCase()}`
    : template
      ? `Duplicar ${EVENT_TYPE_LABELS[template.type as EventType].toLowerCase()}`
      : visibility === 'turma' ? 'Publicar na agenda' : 'Novo compromisso pessoal'

  return (
    <Dialog open onClose={onClose} title={title}>
      <form onSubmit={submit}>
        {template && (
          <p className="mb-3 rounded-lg bg-gold-100 px-3 py-2 text-sm">
            Cópia de “{template.title}”. Troque a <strong>data</strong> e a <strong>turma</strong> antes de salvar.
          </p>
        )}
        {publisher && !editing && (
          <fieldset className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-parchment p-1">
            <legend className="sr-only">Para quem</legend>
            {(['turma', 'pessoal'] as const).map((v) => (
              <label key={v} className={`btn cursor-pointer text-sm ${visibility === v ? 'bg-surface text-brand shadow' : 'text-ink-muted'}`}>
                <input type="radio" name="visibility" value={v} checked={visibility === v} onChange={() => changeVisibility(v)} className="sr-only" />
                {v === 'turma' ? 'Para a turma' : 'Só para mim'}
              </label>
            ))}
          </fieldset>
        )}

        <div className="grid gap-3">
          <div>
            <label className="label" htmlFor="ev-type">Tipo</label>
            <select id="ev-type" name="type" className="field" value={type} onChange={(e) => setType(e.target.value as EventType)}>
              {types.map((t) => (
                <option key={t} value={t}>{EVENT_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ev-title">Título</label>
            <input id="ev-title" name="title" required maxLength={200} defaultValue={source?.title} className="field" placeholder="Ex.: Revisar membro superior" />
            {fieldError('title') && <p className="mt-1 text-sm text-danger">{fieldError('title')}</p>}
          </div>
          <div className="grid grid-cols-[1fr_auto] items-end gap-3">
            <div>
              <label className="label" htmlFor="ev-date">Data</label>
              <input id="ev-date" name="date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field" />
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
                <input id="ev-start" name="start" type="time" required value={start} onChange={(e) => setStart(e.target.value)} className="field" />
              </div>
              <div>
                <label className="label" htmlFor="ev-end">Fim (opcional)</label>
                <input id="ev-end" name="end" type="time" defaultValue={source?.endsAt && !source.allDay ? formatTime(source.endsAt) : ''} className="field" />
                {fieldError('ends_at') && <p className="mt-1 text-sm text-danger">{fieldError('ends_at')}</p>}
              </div>
            </div>
          )}
          <div>
            <label className="label" htmlFor="ev-discipline">Disciplina</label>
            <select key={disciplines.data ? 'ok' : 'loading'} id="ev-discipline" name="disciplineId" className="field" defaultValue={source?.disciplineId ?? ''}>
              <option value="">— Nenhuma —</option>
              {disciplines.data?.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          {visibility === 'turma' && (
            <div>
              <label className="label" htmlFor="ev-group">Turma</label>
              <select key={groups.data ? 'ok' : 'loading'} id="ev-group" name="groupId" className="field" defaultValue={source?.groupId ?? ''}>
                <option value="">Todo o período</option>
                {groups.data
                  ?.filter((g) => g.kind !== 'periodo')
                  .map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
              </select>
            </div>
          )}
          {visibility === 'turma' && <WearItemsFieldset value={wearItems} onChange={setWearItems} />}
          <div>
            <label className="label" htmlFor="ev-desc">Detalhes</label>
            <textarea id="ev-desc" name="description" rows={3} maxLength={5000} defaultValue={source?.description ?? ''} className="field py-2" placeholder="Conteúdo, capítulos, links…" />
          </div>
          {visibility === 'turma' && <NotifyOptions choice={choice} editing={editing} dateChanged={dateChanged} />}
        </div>

        {save.isError && (
          <p role="alert" className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
            {save.error.message}
          </p>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={save.isPending} className="btn-primary">
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
