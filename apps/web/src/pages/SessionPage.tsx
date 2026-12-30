import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Ban, Clock, History, LogOut, MapPin, MessagesSquare, Pencil, Shirt, User, UserPlus, Users, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { SLOT_KIND_LABELS, wearItemsText, type GroupResponse, type SessionDetailResponse, type WorkGroupResponse } from '@turma/shared'
import { Dialog, FormError } from '../components/Dialog'
import { CommentThread } from '../components/CommentThread'
import { ProfessorContactById } from '../components/ProfessorContact'
import { SessionNotes } from '../components/SessionNotes'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { StudentPicker } from '../components/StudentPicker'
import { WearItemsBadge, WearItemsDialog } from '../components/WearItems'
import { api } from '../lib/api'
import { formatDayLong } from '../lib/dates'
import { firstAndLast, titleCase } from '../lib/format'
import { useSessionStream } from '../lib/useSessionStream'

type Rejected = { studentId: string; nome: string; reason: string }[]

export function SessionPage() {
  const [params] = useSearchParams()
  const slotId = params.get('slot') ?? ''
  const date = params.get('data') ?? ''
  const key = ['session', slotId, date] as const
  const q = useQuery({
    queryKey: key,
    queryFn: () => api.get<SessionDetailResponse>('/sessions/detail', { slotId, date }),
    enabled: Boolean(slotId && date),
    refetchInterval: 30_000, // reserva, caso a conexão em tempo real caia
  })
  useSessionStream(slotId, date)

  const [picker, setPicker] = useState<{ groupId: string | null } | null>(null)
  const [editing, setEditing] = useState(false)
  const [wearing, setWearing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  if (!slotId || !date) return <ErrorState error={new Error('Aula não informada.')} />
  if (q.isLoading) return <Skeleton lines={5} />
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />
  const s = q.data
  if (!s) return null

  const cancelled = s.status === 'cancelada'
  const myGroup = s.groups.find((g) => g.id === s.myGroupId) ?? null
  const otherGroups = s.groups.filter((g) => g.id !== s.myGroupId)
  const canCreate = s.canEditGroups && !cancelled && (s.canManageSession || (s.myStudentId !== null && !s.myGroupId))

  return (
    <div className="space-y-6">
      <Link to={`/agenda?data=${date}`} className="btn-ghost -ml-4 text-sm">
        <ArrowLeft size={18} aria-hidden /> Agenda
      </Link>

      <header className="card overflow-hidden">
        <div className="bg-emerald-900 px-5 py-4 text-ivory">
          <p className="text-xs font-bold tracking-wide text-gold-300 uppercase first-letter:uppercase">
            {formatDayLong(date)} · {SLOT_KIND_LABELS[s.kind]}
          </p>
          <h1 className={`mt-1 text-3xl text-ivory ${cancelled ? 'line-through decoration-gold-500' : ''}`}>{s.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 text-sm">
          <span className="flex items-center gap-1.5 font-semibold text-brand">
            <Clock size={16} aria-hidden /> {s.startTime}–{s.endTime}
          </span>
          {s.professorName && (
            <span className="flex items-center gap-1.5">
              <User size={16} aria-hidden /> {s.professorName}
            </span>
          )}
          {s.disciplineId && <ProfessorContactById id={s.professorId} disciplineName={s.title} compact />}
          {s.roomName && (
            <span className="flex items-center gap-1.5">
              <MapPin size={16} aria-hidden /> {s.roomName}
            </span>
          )}
          <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold ${s.audienceOverridden ? 'bg-gold-100 text-gold-700' : 'bg-teal-100 text-brand'}`}>
            <Users size={16} aria-hidden /> {s.audience.name}
            {s.audienceOverridden && ' · alterado'}
          </span>
          {s.canManageSession && (
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setWearing(true)} className="btn-ghost border border-line text-sm">
                <Shirt size={16} aria-hidden /> Roupa e touca
              </button>
              <button type="button" onClick={() => setEditing(true)} className="btn-ghost border border-line text-sm">
                <Pencil size={16} aria-hidden /> Editar esta aula
              </button>
            </div>
          )}
        </div>
        {s.wearItems && !cancelled && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-sm">
            {wearItemsText(s.wearItems) ? (
              <>
                <span className="font-semibold">Vestir ou levar:</span>
                <WearItemsBadge items={s.wearItems} />
              </>
            ) : (
              <span className="text-ink-muted">Não precisa de roupa branca, touca nem máscara.</span>
            )}
            {s.wearItemsOverridden && <span className="text-ink-muted">(só neste dia)</span>}
          </div>
        )}
        {(cancelled || s.notes) && (
          <div className={`border-t border-line px-5 py-3 text-sm ${cancelled ? 'bg-danger/5 font-semibold text-danger' : 'text-ink'}`}>
            {cancelled && (
              <p className="flex items-center gap-1.5">
                <Ban size={16} aria-hidden /> Aula cancelada nesta data.
              </p>
            )}
            {s.notes && <p className="whitespace-pre-line">{s.notes}</p>}
          </div>
        )}
      </header>

      <SessionNotes session={s} />

      {notice && (
        <p role="status" className="rounded-lg bg-gold-100 px-4 py-3 text-sm text-gold-700">
          {notice}
          <button type="button" onClick={() => setNotice(null)} className="ml-2 font-semibold underline">
            ok
          </button>
        </p>
      )}

      <section aria-labelledby="grupos" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="grupos" className="text-2xl">Grupos desta aula</h2>
            <p className="text-sm text-ink-muted">
              {s.students.filter((x) => !x.workGroupId).length} de {s.students.length} alunos sem grupo · até {s.maxGroupSize} por grupo
              <span className="ml-2 inline-flex items-center gap-1 text-teal-500">
                <span className="size-2 animate-pulse rounded-full bg-teal-500" aria-hidden /> ao vivo
              </span>
            </p>
          </div>
          {canCreate && (
            <button type="button" onClick={() => setPicker({ groupId: null })} className="btn-primary">
              <UserPlus size={18} aria-hidden /> {s.canManageSession && s.myGroupId ? 'Montar grupo' : 'Criar meu grupo'}
            </button>
          )}
        </div>

        {s.lastGroup && !s.myGroupId && canCreate && <LastGroupCard session={s} onResult={setNotice} />}

        {myGroup && <GroupCard group={myGroup} session={s} mine onAdd={() => setPicker({ groupId: myGroup.id })} />}

        {s.groups.length === 0 ? (
          <EmptyState title="Nenhum grupo ainda" icon={<Users size={28} />}>
            {cancelled ? 'A aula foi cancelada.' : 'Crie o seu grupo: seus colegas veem na hora quem já está ocupado.'}
          </EmptyState>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {otherGroups.map((g) => (
              <li key={g.id}>
                <GroupCard group={g} session={s} onAdd={() => setPicker({ groupId: g.id })} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="conversa" className="card p-4">
        <h2 id="conversa" className="mb-3 text-2xl">Conversa da aula</h2>
        <CommentThread targetType="session" targetId={`${s.slotId}:${s.sessionDate}`} placeholder="Dúvidas, avisos, combinações sobre esta aula…" />
      </section>

      {picker && <PickerDialog session={s} groupId={picker.groupId} onClose={() => setPicker(null)} onResult={setNotice} />}
      {wearing && (
        <WearItemsDialog
          initial={s.wearItems}
          dayLabel={formatDayLong(s.sessionDate)}
          intro={`${s.title} · ${s.startTime}–${s.endTime} · ${s.audience.name}`}
          save={(wearItems, scope) => api.post('/sessions/wear-items', { slotId: s.slotId, date: s.sessionDate, wearItems, scope })}
          onClose={() => setWearing(false)}
        />
      )}
      {editing && <SessionEditDialog session={s} onClose={() => setEditing(false)} />}
    </div>
  )
}

function rejectedNotice(rejected: Rejected) {
  if (rejected.length === 0) return null
  return `Não entraram: ${rejected.map((r) => `${firstAndLast(r.nome)} (${r.reason})`).join(', ')}.`
}

function useInvalidateSession(s: SessionDetailResponse) {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['session', s.slotId, s.sessionDate] })
}

function GroupCard({ group, session: s, mine = false, onAdd }: { group: WorkGroupResponse; session: SessionDetailResponse; mine?: boolean; onAdd: () => void }) {
  const invalidate = useInvalidateSession(s)
  const remove = useMutation({
    mutationFn: (studentId: string) => api.post('/work-groups/remove-member', { groupId: group.id, studentId }),
    onSettled: invalidate,
  })
  const canEdit = s.canManageSession || (s.canEditGroups && mine)
  const full = group.members.length >= s.maxGroupSize

  return (
    <article className={`card p-4 ${mine ? 'ring-2 ring-gold-500' : ''}`} aria-label={group.name}>
      <header className="flex items-center justify-between gap-2">
        <h3 className="font-sans text-lg font-bold text-brand-strong">
          {group.name} {mine && <span className="ml-1 text-xs font-semibold tracking-wide text-gold-700 uppercase">seu grupo</span>}
        </h3>
        <span className="text-sm text-ink-muted">
          {group.members.length}/{s.maxGroupSize}
        </span>
      </header>
      <ul className="mt-2 space-y-1">
        {group.members.map((m) => {
          const isMe = m.studentId === s.myStudentId
          return (
            <li key={m.studentId} className="flex min-h-9 items-center gap-2 text-sm">
              <span className="flex-1">
                {titleCase(m.nome)}
                {isMe && <span className="ml-1 text-ink-muted">(você)</span>}
              </span>
              {m.subgroupCode && <span className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-brand">{m.subgroupCode}</span>}
              {canEdit && !isMe && (
                <button
                  type="button"
                  onClick={() => remove.mutate(m.studentId)}
                  disabled={remove.isPending}
                  className="btn-ghost min-h-9 px-2 text-ink-muted"
                  aria-label={`Tirar ${titleCase(m.nome)} do grupo`}
                >
                  <X size={16} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <FormError error={remove.error} />
      {mine && (
        <Link
          to={`/grupos?${new URLSearchParams({
            novo: '1',
            nome: `${s.title} — ${group.name}`.slice(0, 80),
            fim: s.sessionDate,
            ...(s.disciplineId ? { disciplina: s.disciplineId } : {}),
            alunos: group.members.map((m) => m.studentId).join(','),
          }).toString()}`}
          className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand"
        >
          <MessagesSquare size={16} aria-hidden /> Abrir mural deste grupo
        </Link>
      )}
      {(canEdit || (mine && s.canEditGroups)) && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
          {canEdit && !full && (
            <button type="button" onClick={onAdd} className="btn-ghost border border-line text-sm">
              <UserPlus size={16} aria-hidden /> Adicionar
            </button>
          )}
          {mine && s.myStudentId && (
            <button type="button" onClick={() => remove.mutate(s.myStudentId as string)} disabled={remove.isPending} className="btn-ghost text-sm text-danger">
              <LogOut size={16} aria-hidden /> Sair do grupo
            </button>
          )}
        </div>
      )}
    </article>
  )
}

function LastGroupCard({ session: s, onResult }: { session: SessionDetailResponse; onResult: (msg: string | null) => void }) {
  const invalidate = useInvalidateSession(s)
  const last = s.lastGroup
  const copy = useMutation({
    mutationFn: () => api.post<{ rejected: Rejected }>('/work-groups/copy', { fromGroupId: last?.groupId, slotId: s.slotId, date: s.sessionDate }),
    onSuccess: (r) => onResult(rejectedNotice(r.rejected)),
    onSettled: invalidate,
  })
  if (!last) return null
  const free = new Set(s.students.filter((x) => !x.workGroupId).map((x) => x.id))
  const others = last.members.filter((m) => m.studentId !== s.myStudentId)

  return (
    <div className="card flex flex-wrap items-center gap-3 border-gold-300 bg-gold-100/40 p-4">
      <History size={22} className="text-gold-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-brand-strong">Seu último grupo em {s.title.split(' ')[0]} ({last.sessionDate.split('-').reverse().slice(0, 2).join('/')})</p>
        <p className="text-sm text-ink-muted">
          {others.map((m, i) => (
            <span key={m.studentId} className={free.has(m.studentId) ? '' : 'line-through'}>
              {firstAndLast(m.nome)}
              {i < others.length - 1 ? ', ' : ''}
            </span>
          ))}
        </p>
      </div>
      <button type="button" onClick={() => copy.mutate()} disabled={copy.isPending} className="btn-primary">
        Recriar aqui
      </button>
      <FormError error={copy.error} />
    </div>
  )
}

function PickerDialog({ session: s, groupId, onClose, onResult }: { session: SessionDetailResponse; groupId: string | null; onClose: () => void; onResult: (msg: string | null) => void }) {
  const invalidate = useInvalidateSession(s)
  const creating = groupId === null
  const selfLocked = creating && !s.canManageSession && s.myStudentId ? [s.myStudentId] : []
  const [selected, setSelected] = useState<string[]>(creating && s.myStudentId && !s.myGroupId ? [s.myStudentId] : [])
  const current = s.groups.find((g) => g.id === groupId)
  const capacity = s.maxGroupSize - (current?.members.length ?? 0)

  const save = useMutation({
    mutationFn: () =>
      creating
        ? api.post<{ rejected: Rejected }>('/work-groups/create', { slotId: s.slotId, date: s.sessionDate, studentIds: selected })
        : api.post<{ rejected: Rejected }>('/work-groups/add-members', { groupId, studentIds: selected }),
    onSuccess: (r) => {
      onResult(rejectedNotice(r.rejected))
      onClose()
    },
    onSettled: invalidate,
  })

  return (
    <Dialog open onClose={onClose} title={creating ? 'Montar grupo' : `Adicionar ao ${current?.name ?? 'grupo'}`}>
      <StudentPicker
        students={s.students}
        groups={s.groups}
        targetGroupId={groupId}
        locked={selfLocked}
        selected={selected}
        onChange={setSelected}
        capacity={capacity}
      />
      <FormError error={save.error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
        <button type="button" onClick={() => save.mutate()} disabled={save.isPending || selected.length === 0} className="btn-primary">
          {save.isPending ? 'Salvando…' : creating ? 'Criar grupo' : 'Adicionar'}
        </button>
      </div>
    </Dialog>
  )
}

function SessionEditDialog({ session: s, onClose }: { session: SessionDetailResponse; onClose: () => void }) {
  const qc = useQueryClient()
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.post('/sessions/update', { slotId: s.slotId, date: s.sessionDate, ...body }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['session', s.slotId, s.sessionDate] })
      await qc.invalidateQueries({ queryKey: ['agenda'] })
      onClose()
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const text = (name: string) => String(f.get(name) ?? '').trim()
    // Só envia o que mudou: o resto continua acompanhando a grade semanal.
    const changed = <T,>(value: T, current: T) => (value === current ? undefined : value)
    save.mutate({
      status: f.get('cancelled') ? 'cancelada' : 'normal',
      startTime: changed(text('startTime'), s.startTime),
      endTime: changed(text('endTime'), s.endTime),
      audienceGroupId: changed(text('audienceGroupId'), s.audience.id),
      roomName: changed(text('roomName') || null, s.roomName),
      notes: changed(text('notes') || null, s.notes),
      maxGroupSize: changed(Number(f.get('maxGroupSize')), s.maxGroupSize),
    })
  }

  return (
    <Dialog open onClose={onClose} title="Editar esta aula">
      <p className="-mt-2 mb-4 text-sm text-ink-muted">Vale só para {formatDayLong(s.sessionDate)}. Para mudar todas as semanas, use “Grade semanal” em Mais.</p>
      <form onSubmit={submit} className="grid gap-3">
        <label className="flex min-h-11 items-center gap-2 rounded-lg border border-danger/30 bg-danger/5 px-3 font-semibold text-danger">
          <input type="checkbox" name="cancelled" defaultChecked={s.status === 'cancelada'} className="size-5 accent-danger" />
          Aula cancelada nesta data
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="se-start">Início</label>
            <input id="se-start" name="startTime" type="time" required defaultValue={s.startTime} className="field" />
          </div>
          <div>
            <label className="label" htmlFor="se-end">Fim</label>
            <input id="se-end" name="endTime" type="time" required defaultValue={s.endTime} className="field" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="se-aud">Quem participa</label>
          <select id="se-aud" name="audienceGroupId" defaultValue={s.audience.id} className="field">
            {groups.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.kind === 'periodo' ? 'Todos (A e B juntas)' : g.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <div>
            <label className="label" htmlFor="se-room">Sala / local</label>
            <input id="se-room" name="roomName" defaultValue={s.roomName ?? ''} maxLength={120} className="field" placeholder="Ex.: Lab. Morfologia" />
          </div>
          <div>
            <label className="label" htmlFor="se-max">Máx. grupo</label>
            <input id="se-max" name="maxGroupSize" type="number" min={2} max={60} defaultValue={s.maxGroupSize} className="field" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="se-notes">Observação</label>
          <textarea id="se-notes" name="notes" rows={2} maxLength={2000} defaultValue={s.notes ?? ''} className="field py-2" placeholder="Ex.: levar jaleco" />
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
