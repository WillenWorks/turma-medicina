import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Leaf, Pencil, Plus, Shirt, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import {
  canPublish,
  SLOT_KIND_LABELS,
  SLOT_KINDS,
  WEEKDAY_LABELS,
  type DisciplineResponse,
  type GroupResponse,
  type ProfessorResponse,
  type ScheduleSlotResponse,
  type SlotKind,
  type WearItem,
} from '@turma/shared'
import { useMe } from '../auth/useMe'
import { Dialog, FormError } from '../components/Dialog'
import { ErrorState, Skeleton } from '../components/States'
import { WearItemsBadge, WearItemsDialog, WearItemsFieldset } from '../components/WearItems'
import { api } from '../lib/api'
import { todayLocal } from '../lib/dates'

const WEEKDAYS = [1, 2, 3, 4, 5, 6]

type Editing = { mode: 'create'; weekday: number } | { mode: 'edit'; slot: ScheduleSlotResponse } | { mode: 'delete' | 'wear'; slot: ScheduleSlotResponse }

export function SchedulePage() {
  const { data: me } = useMe()
  const slots = useQuery({ queryKey: ['schedule-slots'], queryFn: () => api.get<ScheduleSlotResponse[]>('/schedule/slots') })
  const [editing, setEditing] = useState<Editing | null>(null)
  const today = todayLocal()

  if (me && !canPublish(me.user.role)) return <Navigate to="/" replace />

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Grade semanal</h1>
          <p className="max-w-2xl text-ink-muted">
            Mudanças aqui valem <strong>a partir da data escolhida</strong>; as semanas anteriores ficam como estavam. Para mexer em uma aula só
            (cancelar, juntar A e B, trocar sala), abra a aula na Agenda. A camiseta marca <strong>roupa branca, touca e máscara</strong>.
          </p>
        </div>
      </header>

      {slots.isLoading && <Skeleton lines={6} />}
      {slots.isError && <ErrorState error={slots.error} onRetry={() => void slots.refetch()} />}

      {slots.data && (
        <div className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3">
          {WEEKDAYS.map((wd) => {
            const items = slots.data.filter((s) => s.weekday === wd)
            if (wd === 6 && items.length === 0) return null
            return (
              <section key={wd} aria-labelledby={`wd-${wd}`} className="card min-w-0 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 id={`wd-${wd}`} className="text-2xl">{WEEKDAY_LABELS[wd]}</h2>
                  <button type="button" onClick={() => setEditing({ mode: 'create', weekday: wd })} className="btn-ghost text-sm" aria-label={`Nova aula na ${WEEKDAY_LABELS[wd]}`}>
                    <Plus size={16} aria-hidden /> Aula
                  </button>
                </div>
                <ul className="divide-y divide-line">
                  {items.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-x-3 py-2 sm:flex-nowrap">
                      <span className="w-24 shrink-0 text-sm font-semibold tabular-nums text-brand">
                        {s.startTime}–{s.endTime}
                      </span>
                      <span className="h-8 w-1 shrink-0 rounded" style={{ backgroundColor: s.color ?? 'var(--color-teal-500)' }} aria-hidden />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 truncate font-semibold">
                          {s.kind === 'area_verde' && <Leaf size={14} className="text-teal-500" aria-hidden />}
                          {s.disciplineName ?? SLOT_KIND_LABELS[s.kind]}
                        </p>
                        <p className="truncate text-xs text-ink-muted">
                          {s.groupCode ? `Turma ${s.groupCode}` : 'Todos'} · {SLOT_KIND_LABELS[s.kind]}
                          {s.roomName ? ` · ${s.roomName}` : ''}
                          {s.validFrom > today ? ` · a partir de ${s.validFrom.split('-').reverse().join('/')}` : ''}
                          {s.validUntil ? ` · até ${s.validUntil.split('-').reverse().join('/')}` : ''}
                        </p>
                        <WearItemsBadge items={s.wearItems} small />
                      </div>
                      {/* No celular os botões vão para a linha de baixo: o nome da aula precisa do espaço. */}
                      <div className="flex w-full shrink-0 justify-end sm:w-auto">
                        <button type="button" onClick={() => setEditing({ mode: 'wear', slot: s })} className="btn-ghost min-h-10 px-2" aria-label="Roupa branca, touca e máscara" title="Roupa branca, touca e máscara">
                          <Shirt size={16} />
                        </button>
                        <button type="button" onClick={() => setEditing({ mode: 'edit', slot: s })} className="btn-ghost min-h-10 px-2" aria-label="Editar">
                          <Pencil size={16} />
                        </button>
                        <button type="button" onClick={() => setEditing({ mode: 'delete', slot: s })} className="btn-ghost min-h-10 px-2 text-danger" aria-label="Remover">
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </li>
                  ))}
                  {items.length === 0 && <li className="py-3 text-sm text-ink-muted">Sem aulas.</li>}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      {editing?.mode === 'delete' && <DeleteSlotDialog slot={editing.slot} onClose={() => setEditing(null)} />}
      {editing?.mode === 'wear' && <SlotWearDialog slot={editing.slot} onClose={() => setEditing(null)} />}
      {editing && editing.mode !== 'delete' && editing.mode !== 'wear' && (
        <SlotFormDialog slot={editing.mode === 'edit' ? editing.slot : null} weekday={editing.mode === 'create' ? editing.weekday : editing.slot.weekday} onClose={() => setEditing(null)} />
      )}
    </div>
  )
}

function useRefreshSchedule() {
  const qc = useQueryClient()
  return async () => {
    await qc.invalidateQueries({ queryKey: ['schedule-slots'] })
    await qc.invalidateQueries({ queryKey: ['agenda'] })
  }
}

function SlotFormDialog({ slot, weekday, onClose }: { slot: ScheduleSlotResponse | null; weekday: number; onClose: () => void }) {
  const refresh = useRefreshSchedule()
  const disciplines = useQuery({ queryKey: ['disciplines'], queryFn: () => api.get<DisciplineResponse[]>('/disciplines') })
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const professors = useQuery({ queryKey: ['professors'], queryFn: () => api.get<ProfessorResponse[]>('/professors') })
  const [wearItems, setWearItems] = useState<WearItem[]>([])
  const [kind, setKind] = useState<SlotKind>(slot?.kind ?? 'teorica')

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      slot ? api.post('/schedule/slots/update', body, { id: slot.id }) : api.post('/schedule/slots/create', body),
    onSuccess: async () => {
      await refresh()
      onClose()
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const opt = (name: string) => String(f.get(name) ?? '') || null
    const when = String(f.get('when'))
    save.mutate({
      disciplineId: kind === 'area_verde' ? null : opt('disciplineId'),
      groupId: opt('groupId'),
      professorId: kind === 'area_verde' ? null : opt('professorId'),
      roomName: opt('roomName'),
      kind,
      weekday: Number(f.get('weekday')),
      startTime: f.get('startTime'),
      endTime: f.get('endTime'),
      notes: opt('notes'),
      ...(slot ? { effectiveFrom: when } : { validFrom: when, wearItems: wearItems.length ? wearItems : null }),
    })
  }

  return (
    <Dialog open onClose={onClose} title={slot ? 'Editar aula da grade' : 'Nova aula na grade'}>
      <form onSubmit={submit} className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="sf-kind">Tipo</label>
            <select id="sf-kind" className="field" value={kind} onChange={(e) => setKind(e.target.value as SlotKind)}>
              {SLOT_KINDS.map((k) => (
                <option key={k} value={k}>{SLOT_KIND_LABELS[k]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sf-wd">Dia</label>
            <select id="sf-wd" name="weekday" className="field" defaultValue={weekday}>
              {WEEKDAYS.map((d) => (
                <option key={d} value={d}>{WEEKDAY_LABELS[d]}</option>
              ))}
            </select>
          </div>
        </div>
        {kind !== 'area_verde' && (
          <>
            <div>
              <label className="label" htmlFor="sf-disc">Disciplina</label>
              <select id="sf-disc" name="disciplineId" required className="field" defaultValue={slot?.disciplineId ?? ''}>
                <option value="" disabled>Escolha…</option>
                {disciplines.data?.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="sf-prof">Professor(a)</label>
              <select id="sf-prof" name="professorId" className="field" defaultValue={slot?.professorId ?? ''}>
                <option value="">— Não informado —</option>
                {professors.data?.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </>
        )}
        <div>
          <label className="label" htmlFor="sf-group">Turma</label>
          <select id="sf-group" name="groupId" className="field" defaultValue={slot?.groupId ?? ''}>
            <option value="">Todos (A e B)</option>
            {groups.data
              ?.filter((g) => g.kind !== 'periodo')
              .map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="sf-start">Início</label>
            <input id="sf-start" name="startTime" type="time" required defaultValue={slot?.startTime ?? '08:00'} className="field" />
          </div>
          <div>
            <label className="label" htmlFor="sf-end">Fim</label>
            <input id="sf-end" name="endTime" type="time" required defaultValue={slot?.endTime ?? '10:00'} className="field" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="sf-room">Sala / local</label>
          <input id="sf-room" name="roomName" maxLength={120} defaultValue={slot?.roomName ?? ''} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="sf-notes">Observação</label>
          <input id="sf-notes" name="notes" maxLength={2000} defaultValue={slot?.notes ?? ''} className="field" />
        </div>
        {!slot && <WearItemsFieldset value={wearItems} onChange={setWearItems} />}
        <div className="rounded-lg bg-gold-100/60 p-3">
          <label className="label" htmlFor="sf-when">{slot ? 'Vale a partir de' : 'Começa em'}</label>
          <input id="sf-when" name="when" type="date" required defaultValue={todayLocal()} className="field" />
        </div>
        <FormError error={save.error} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={save.isPending} className="btn-primary">{save.isPending ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Dialog>
  )
}

function SlotWearDialog({ slot, onClose }: { slot: ScheduleSlotResponse; onClose: () => void }) {
  return (
    <WearItemsDialog
      initial={slot.wearItems}
      intro={
        <>
          <strong>{slot.disciplineName ?? SLOT_KIND_LABELS[slot.kind]}</strong> · {WEEKDAY_LABELS[slot.weekday]} {slot.startTime}–{slot.endTime} ·{' '}
          {slot.groupCode ? `Turma ${slot.groupCode}` : 'Todos'}. Vale para todas as semanas desta aula. Se um dia for diferente (ex.: teórica em sala),
          abra a aula desse dia na Agenda.
        </>
      }
      save={(wearItems) => api.post('/schedule/slots/wear-items', { wearItems }, { id: slot.id })}
      onClose={onClose}
    />
  )
}

function DeleteSlotDialog({ slot, onClose }: { slot: ScheduleSlotResponse; onClose: () => void }) {
  const refresh = useRefreshSchedule()
  const remove = useMutation({
    mutationFn: (effectiveFrom: string) => api.post('/schedule/slots/delete', { effectiveFrom }, { id: slot.id }),
    onSuccess: async () => {
      await refresh()
      onClose()
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    remove.mutate(String(new FormData(e.currentTarget).get('when')))
  }

  return (
    <Dialog open onClose={onClose} title="Remover da grade">
      <form onSubmit={submit}>
        <p>
          <strong>{slot.disciplineName ?? SLOT_KIND_LABELS[slot.kind]}</strong> · {WEEKDAY_LABELS[slot.weekday]} {slot.startTime}–{slot.endTime}
        </p>
        <label className="label mt-4" htmlFor="del-when">Deixa de acontecer a partir de</label>
        <input id="del-when" name="when" type="date" required defaultValue={todayLocal()} className="field" />
        <p className="mt-2 text-sm text-ink-muted">As aulas antes dessa data (e os grupos registrados nelas) continuam no histórico.</p>
        <FormError error={remove.error} />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
          <button type="submit" disabled={remove.isPending} className="btn bg-danger text-surface hover:bg-danger/90">Remover</button>
        </div>
      </form>
    </Dialog>
  )
}
