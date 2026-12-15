import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Bell, BellOff, Flag, LogOut, MessageSquareReply, Pencil, Pin, PinOff, Send, ShieldAlert, Trash2, UserPlus, Users, XCircle } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import type { WallPostItem, WallResponse } from '@turma/shared'
import { WALL_BODY_MAX, WALL_REPORT_REASON_LABELS, WALL_REPORT_REASONS } from '@turma/shared/schemas'
import { Dialog, FormError } from '../components/Dialog'
import { ErrorState, Skeleton } from '../components/States'
import { AttachmentList, AttachmentPicker, PendingAttachments, useAttachmentUploads } from '../components/wall/Attachments'
import { MemberPicker } from '../components/wall/MemberPicker'
import { api, ApiError } from '../lib/api'
import { formatDayShort, todayLocal } from '../lib/dates'
import { titleCase } from '../lib/format'
import { linkify } from '../lib/linkify'
import { SPACE_KIND_LABELS, timeAgo, useWall, useWallStream, wallKey, WALLS_KEY } from '../lib/wall'

/** Um mural (spec 0018): postagens com respostas, fixadas no topo, denúncia, silenciar. */
export function WallPage() {
  const [params] = useSearchParams()
  const space = params.get('space') ?? ''
  const q = useWall(space)
  useWallStream(space, q.isSuccess)

  if (q.isLoading) return <Skeleton lines={5} />
  if (q.isError) {
    const gone = q.error instanceof ApiError && q.error.code === 'NOT_FOUND'
    return (
      <div className="max-w-2xl">
        <BackLink />
        {gone ? (
          <p className="card p-4">Este mural não existe mais ou você não faz parte dele.</p>
        ) : (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} />
        )}
      </div>
    )
  }
  if (!q.data) return null
  return <Wall space={space} data={q.data} />
}

function BackLink() {
  return (
    <Link to="/grupos" className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-brand">
      <ArrowLeft size={18} aria-hidden /> Grupos
    </Link>
  )
}

function useRefresh(space: string) {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: wallKey(space) })
    void qc.invalidateQueries({ queryKey: WALLS_KEY })
  }
}

function Wall({ space, data }: { space: string; data: WallResponse }) {
  const refresh = useRefresh(space)
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [reporting, setReporting] = useState<WallPostItem | null>(null)

  return (
    <div className="max-w-2xl">
      <BackLink />
      <WallHeader space={space} data={data} />

      <p className="mt-4 flex gap-2 rounded-lg border border-gold-300 bg-gold-100/60 px-3 py-2 text-sm">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-gold-700" aria-hidden />
        <span>
          <strong>Nada que identifique paciente</strong> (nome, iniciais com leito, foto, prontuário, exames). O que você posta é responsabilidade
          sua e só os membros deste mural leem.
        </span>
      </p>

      {data.readOnly ? (
        <p className="mt-4 rounded-lg bg-parchment px-3 py-2 text-sm font-semibold">Grupo encerrado: o mural agora é só leitura e será excluído 6 meses após o fim.</p>
      ) : (
        <div className="mt-4">
          <Composer space={space} onDone={refresh} placeholder="Escreva para o grupo…" />
        </div>
      )}

      {data.posts.length === 0 && <p className="mt-6 text-ink-muted">Ninguém postou ainda.</p>}
      <ul className="mt-6 space-y-4">
        {data.posts.map((p) => (
          <li key={p.id}>
            <PostCard post={p} readOnly={data.readOnly} onReply={() => setReplyTo(replyTo === p.id ? null : p.id)} onReport={setReporting} onChanged={refresh} />
            {(p.replies.length > 0 || replyTo === p.id) && (
              <div className="mt-2 ml-4 space-y-2 border-l-2 border-line pl-3 sm:ml-8">
                {p.replies.map((r) => (
                  <PostCard key={r.id} post={r} reply readOnly={data.readOnly} onReport={setReporting} onChanged={refresh} />
                ))}
                {replyTo === p.id && !data.readOnly && (
                  <Composer space={space} parentId={p.id} autoFocus placeholder="Responder…" onDone={() => { setReplyTo(null); refresh() }} />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {reporting && <ReportDialog post={reporting} onClose={() => setReporting(null)} onDone={refresh} />}
    </div>
  )
}

function WallHeader({ space, data }: { space: string; data: WallResponse }) {
  const s = data.space
  const navigate = useNavigate()
  const refresh = useRefresh(space)
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const study = data.studyGroup
  const mute = useMutation({ mutationFn: (muted: boolean) => api.post('/walls/mute', { muted }, { space }), onSettled: refresh })
  const leave = useMutation({
    mutationFn: () => api.post('/study-groups/leave', undefined, { id: study?.id }),
    onSuccess: () => {
      refresh()
      void navigate('/grupos')
    },
  })
  const close = useMutation({ mutationFn: () => api.post('/study-groups/close', undefined, { id: study?.id }), onSettled: refresh })

  return (
    <header className="card p-4">
      <p className="text-xs font-bold tracking-wider text-ink-muted uppercase">
        {SPACE_KIND_LABELS[s.kind]}
        {s.disciplineName ? ` · ${s.disciplineName}` : ''}
      </p>
      <h1 className="mt-1 text-2xl md:text-3xl">{s.name}</h1>
      {study && (
        <p className="mt-1 text-sm text-ink-muted">
          Criado por {titleCase(study.createdByName)} · {s.ended ? 'encerrado' : study.endsOn ? `até ${formatDayShort(study.endsOn).day}` : 'sem data de fim'}
        </p>
      )}
      <details className="mt-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1 text-sm font-semibold text-brand">
          <Users size={16} aria-hidden /> {data.members.length} {data.members.length === 1 ? 'membro' : 'membros'}
        </summary>
        <ul className="mt-1 columns-1 text-sm sm:columns-2">
          {data.members.map((m) => (
            <li key={m.studentId}>{titleCase(m.name)}</li>
          ))}
        </ul>
      </details>
      <div className="mt-2 flex flex-wrap gap-2 border-t border-line pt-3">
        <button type="button" onClick={() => mute.mutate(!s.muted)} disabled={mute.isPending} className="btn-ghost border border-line text-sm">
          {s.muted ? <Bell size={16} aria-hidden /> : <BellOff size={16} aria-hidden />} {s.muted ? 'Voltar a avisar' : 'Silenciar'}
        </button>
        {study && !s.ended && (
          <>
            <button type="button" onClick={() => setAdding(true)} className="btn-ghost border border-line text-sm">
              <UserPlus size={16} aria-hidden /> Adicionar colegas
            </button>
            <button type="button" onClick={() => setEditing(true)} className="btn-ghost border border-line text-sm">
              <Pencil size={16} aria-hidden /> Nome e data
            </button>
            <button
              type="button"
              onClick={() => window.confirm('Encerrar o grupo para todos? O mural fica só para leitura.') && close.mutate()}
              className="btn-ghost border border-line text-sm"
            >
              <XCircle size={16} aria-hidden /> Encerrar
            </button>
          </>
        )}
        {study && (
          <button type="button" onClick={() => window.confirm(`Sair de "${s.name}"?`) && leave.mutate()} className="btn-ghost border border-line text-sm">
            <LogOut size={16} aria-hidden /> Sair do grupo
          </button>
        )}
      </div>
      <FormError error={mute.error ?? leave.error ?? close.error} />
      {study && editing && <EditStudyGroupDialog id={study.id} name={s.name} endsOn={study.endsOn} onClose={() => setEditing(false)} onDone={refresh} />}
      {study && adding && (
        <AddMembersDialog id={study.id} exclude={data.members.map((m) => m.studentId)} onClose={() => setAdding(false)} onDone={refresh} />
      )}
    </header>
  )
}

function Composer({ space, parentId, onDone, placeholder, autoFocus = false }: { space: string; parentId?: string; onDone: () => void; placeholder: string; autoFocus?: boolean }) {
  const [draft, setDraft] = useState('')
  const uploads = useAttachmentUploads(space)
  const create = useMutation({
    mutationFn: (body: string) => api.post('/walls/posts/create', { space, body, parentId, attachmentIds: uploads.ids }),
    onSuccess: () => {
      setDraft('')
      uploads.clear()
      onDone()
    },
  })
  const ready = (draft.trim().length > 0 || uploads.ids.length > 0) && !uploads.busy
  function submit(e: FormEvent) {
    e.preventDefault()
    if (ready) create.mutate(draft.trim())
  }
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e)
  }
  return (
    <form onSubmit={submit}>
      <label className="sr-only" htmlFor={`composer-${parentId ?? 'top'}`}>
        {placeholder}
      </label>
      <textarea
        id={`composer-${parentId ?? 'top'}`}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        rows={parentId ? 2 : 3}
        maxLength={WALL_BODY_MAX}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="field"
      />
      <PendingAttachments uploads={uploads} />
      {uploads.items.length > 0 && <p className="mt-1 text-xs text-ink-muted">Só os membros deste mural veem os anexos. Nada de foto ou documento de paciente.</p>}
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          <AttachmentPicker uploads={uploads} idSuffix={parentId ?? 'top'} />
          <span className="text-xs text-ink-muted">{draft.length > WALL_BODY_MAX - 300 ? `${draft.length}/${WALL_BODY_MAX}` : 'Ctrl+Enter envia'}</span>
        </span>
        <button type="submit" disabled={create.isPending || !ready} className="btn-primary min-h-10 text-sm">
          <Send size={16} aria-hidden /> {parentId ? 'Responder' : 'Postar'}
        </button>
      </div>
      <FormError error={create.error} />
    </form>
  )
}

function PostBody({ text }: { text: string }) {
  return (
    <p className="mt-1 break-words whitespace-pre-wrap">
      {linkify(text).map((seg, i) =>
        seg.href ? (
          <a key={i} href={seg.href} target="_blank" rel="noopener noreferrer nofollow" className="text-brand underline">
            {seg.text}
          </a>
        ) : (
          <span key={i}>{seg.text}</span>
        ),
      )}
    </p>
  )
}

function PostCard({
  post: p,
  reply = false,
  readOnly,
  onReply,
  onReport,
  onChanged,
}: {
  post: WallPostItem
  reply?: boolean
  readOnly: boolean
  onReply?: () => void
  onReport: (p: WallPostItem) => void
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const update = useMutation({
    mutationFn: (body: string) => api.post('/walls/posts/update', { body }, { id: p.id }),
    onSuccess: () => {
      setEditing(null)
      onChanged()
    },
  })
  const remove = useMutation({ mutationFn: () => api.post('/walls/posts/delete', undefined, { id: p.id }), onSettled: onChanged })
  const pin = useMutation({ mutationFn: () => api.post('/walls/posts/pin', { pinned: !p.pinned }, { id: p.id }), onSettled: onChanged })

  return (
    <article className={`rounded-xl px-4 py-3 ${reply ? 'bg-parchment/60' : 'card'} ${p.pinned ? 'ring-2 ring-gold-300' : ''}`}>
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold text-brand-strong">{titleCase(p.author.name)}</span>
        <span className="text-ink-muted">{timeAgo(p.createdAt)}</span>
        {p.editedAt && <span className="text-xs text-ink-muted">(editado)</span>}
        {p.pinned && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700">
            <Pin size={12} aria-hidden /> fixada
          </span>
        )}
      </p>
      {p.hidden && (
        <p className="mt-1 rounded bg-gold-100 px-2 py-1 text-xs font-semibold text-gold-700">
          Oculta para revisão da liderança{p.mine ? ' — só você ainda vê o texto' : ''}
        </p>
      )}
      {editing !== null ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (editing.trim()) update.mutate(editing.trim())
          }}
          className="mt-2"
        >
          <textarea value={editing} onChange={(e) => setEditing(e.target.value)} rows={3} maxLength={WALL_BODY_MAX} className="field" aria-label="Editar postagem" />
          <div className="mt-1 flex gap-2">
            <button type="submit" disabled={update.isPending} className="btn-primary min-h-10 text-sm">
              Salvar
            </button>
            <button type="button" onClick={() => setEditing(null)} className="btn-ghost min-h-10 text-sm">
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <>
          {p.body ? <PostBody text={p.body} /> : null}
          <AttachmentList items={p.attachments ?? []} />
        </>
      )}
      <div className="mt-2 flex flex-wrap gap-1 text-sm">
        {!reply && !readOnly && onReply && (
          <Action onClick={onReply} icon={<MessageSquareReply size={15} aria-hidden />}>
            Responder
          </Action>
        )}
        {!reply && !readOnly && (
          <Action onClick={() => pin.mutate()} icon={p.pinned ? <PinOff size={15} aria-hidden /> : <Pin size={15} aria-hidden />}>
            {p.pinned ? 'Desafixar' : 'Fixar'}
          </Action>
        )}
        {p.mine && !readOnly && editing === null && p.body !== null && (
          <Action onClick={() => setEditing(p.body)} icon={<Pencil size={15} aria-hidden />}>
            Editar
          </Action>
        )}
        {p.mine && (
          <Action onClick={() => window.confirm(reply ? 'Apagar esta resposta?' : 'Apagar esta postagem e as respostas dela?') && remove.mutate()} icon={<Trash2 size={15} aria-hidden />}>
            Apagar
          </Action>
        )}
        {!p.mine && !p.reportedByMe && (
          <Action onClick={() => onReport(p)} icon={<Flag size={15} aria-hidden />}>
            Denunciar
          </Action>
        )}
        {p.reportedByMe && <span className="px-2 py-1 text-xs text-ink-muted">Você denunciou</span>}
      </div>
      <FormError error={update.error ?? remove.error ?? pin.error} />
    </article>
  )
}

function Action({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-ink-muted hover:bg-parchment hover:text-brand">
      {icon}
      {children}
    </button>
  )
}

function ReportDialog({ post, onClose, onDone }: { post: WallPostItem; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState<(typeof WALL_REPORT_REASONS)[number]>('paciente')
  const [note, setNote] = useState('')
  const report = useMutation({
    mutationFn: () => api.post('/walls/posts/report', { reason, note: note.trim() || undefined }, { id: post.id }),
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <Dialog open onClose={onClose} title="Denunciar postagem">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          report.mutate()
        }}
        className="space-y-3"
      >
        <p className="text-sm text-ink-muted">
          A postagem fica oculta na hora para todo o grupo e vai para a liderança decidir (restaurar ou remover). Seu nome não aparece para o grupo.
        </p>
        <fieldset className="space-y-1">
          <legend className="label">Motivo</legend>
          {WALL_REPORT_REASONS.map((r) => (
            <label key={r} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="size-5 accent-emerald-700" />
              {WALL_REPORT_REASON_LABELS[r]}
            </label>
          ))}
        </fieldset>
        <label className="block">
          <span className="label">Detalhe (opcional)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="field" />
        </label>
        <FormError error={report.error} />
        <button type="submit" disabled={report.isPending} className="btn-primary w-full">
          <Flag size={16} aria-hidden /> Denunciar e ocultar
        </button>
      </form>
    </Dialog>
  )
}

function EditStudyGroupDialog({ id, name, endsOn, onClose, onDone }: { id: string; name: string; endsOn: string | null; onClose: () => void; onDone: () => void }) {
  const [value, setValue] = useState(name)
  const [hasEnd, setHasEnd] = useState(endsOn !== null)
  const [date, setDate] = useState(endsOn ?? todayLocal())
  const save = useMutation({
    mutationFn: () => api.post('/study-groups/update', { name: value.trim(), endsOn: hasEnd ? date : null }, { id }),
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <Dialog open onClose={onClose} title="Nome e data">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate()
        }}
        className="space-y-3"
      >
        <label className="block">
          <span className="label">Nome</span>
          <input value={value} onChange={(e) => setValue(e.target.value)} required minLength={2} maxLength={80} className="field" />
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" checked={!hasEnd} onChange={() => setHasEnd(false)} className="size-5 accent-emerald-700" /> Sem data de fim
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" checked={hasEnd} onChange={() => setHasEnd(true)} className="size-5 accent-emerald-700" /> Até
          <input type="date" value={date} min={todayLocal()} onChange={(e) => { setDate(e.target.value); setHasEnd(true) }} className="field w-auto" aria-label="Data de fim" />
        </label>
        <FormError error={save.error} />
        <button type="submit" disabled={save.isPending} className="btn-primary w-full">
          Salvar
        </button>
      </form>
    </Dialog>
  )
}

function AddMembersDialog({ id, exclude, onClose, onDone }: { id: string; exclude: string[]; onClose: () => void; onDone: () => void }) {
  const [selected, setSelected] = useState<string[]>([])
  const add = useMutation({
    mutationFn: () => api.post('/study-groups/add-members', { studentIds: selected }, { id }),
    onSuccess: () => {
      onDone()
      onClose()
    },
  })
  return (
    <Dialog open onClose={onClose} title="Adicionar colegas">
      <MemberPicker selected={selected} onChange={setSelected} exclude={exclude} />
      <FormError error={add.error} />
      <button type="button" disabled={add.isPending || selected.length === 0} onClick={() => add.mutate()} className="btn-primary mt-4 w-full">
        Adicionar {selected.length > 0 ? selected.length : ''}
      </button>
    </Dialog>
  )
}
