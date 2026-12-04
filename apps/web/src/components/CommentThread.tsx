import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Send, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { ROLE_LABELS, type CommentResponse, type CommentTarget } from '@turma/shared'
import { api } from '../lib/api'
import { FormError } from './Dialog'

const MAX_LENGTH = 2000

export const commentsKey = (targetType: CommentTarget, targetId: string) => ['comments', targetType, targetId]

function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'agora'
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
}

export function CommentThread({ targetType, targetId, placeholder = 'Escreva um comentário…' }: { targetType: CommentTarget; targetId: string; placeholder?: string }) {
  const qc = useQueryClient()
  const key = commentsKey(targetType, targetId)
  const q = useQuery({ queryKey: key, queryFn: () => api.get<CommentResponse[]>('/comments', { targetType, targetId }) })
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null)
  const refresh = () => qc.invalidateQueries({ predicate: (query) => query.queryKey[0] === 'comments' || query.queryKey[0] === 'tasks' || query.queryKey[0] === 'session-notes' })

  const create = useMutation({
    mutationFn: (body: string) => api.post('/comments/create', { targetType, targetId, body }),
    onSuccess: () => setDraft(''),
    onSettled: refresh,
  })
  const update = useMutation({
    mutationFn: (v: { id: string; body: string }) => api.post('/comments/update', { body: v.body }, { id: v.id }),
    onSuccess: () => setEditing(null),
    onSettled: refresh,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.post('/comments/delete', undefined, { id }),
    onSettled: refresh,
  })

  function submit(e: FormEvent) {
    e.preventDefault()
    if (draft.trim()) create.mutate(draft.trim())
  }
  // Ctrl/⌘+Enter envia, como em apps de mensagem.
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e)
  }

  return (
    <div>
      {q.data && q.data.length === 0 && <p className="text-sm text-ink-muted">Ninguém comentou ainda.</p>}
      <ul className="space-y-3">
        {q.data?.map((c) => (
          <li key={c.id} className={`rounded-lg px-3 py-2 ${c.mine ? 'bg-teal-100/60' : 'bg-parchment/70'}`}>
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold text-emerald-900">{c.author.name}</span>
              {c.author.role !== 'aluno' && <span className="text-[11px] font-bold tracking-wide text-gold-700 uppercase">{ROLE_LABELS[c.author.role]}</span>}
              <span className="text-xs text-ink-muted">
                {timeAgo(c.createdAt)}
                {c.editedAt && ' · editado'}
              </span>
              <span className="ml-auto flex">
                {c.mine && (
                  <button type="button" onClick={() => setEditing({ id: c.id, body: c.body })} className="btn-ghost min-h-8 px-1.5" aria-label="Editar comentário">
                    <Pencil size={14} />
                  </button>
                )}
                {c.canDelete && (
                  <button
                    type="button"
                    onClick={() => window.confirm('Apagar este comentário?') && remove.mutate(c.id)}
                    className="btn-ghost min-h-8 px-1.5 text-danger"
                    aria-label="Apagar comentário"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </span>
            </p>
            {editing?.id === c.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  update.mutate(editing)
                }}
                className="mt-1"
              >
                <textarea
                  value={editing.body}
                  onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                  maxLength={MAX_LENGTH}
                  rows={2}
                  className="field py-2 text-sm"
                  aria-label="Editar comentário"
                />
                <div className="mt-1 flex justify-end gap-1">
                  <button type="button" onClick={() => setEditing(null)} className="btn-ghost min-h-9 text-sm">Cancelar</button>
                  <button type="submit" disabled={update.isPending} className="btn-primary min-h-9 text-sm">Salvar</button>
                </div>
              </form>
            ) : (
              <p className="mt-0.5 text-sm whitespace-pre-line break-words">{c.body}</p>
            )}
          </li>
        ))}
      </ul>
      <FormError error={update.error ?? remove.error} />
      <form onSubmit={submit} className="mt-3 flex items-end gap-2">
        <label className="sr-only" htmlFor={`c-${targetType}-${targetId}`}>Novo comentário</label>
        <textarea
          id={`c-${targetType}-${targetId}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={MAX_LENGTH}
          rows={1}
          placeholder={placeholder}
          className="field min-h-11 flex-1 resize-y py-2.5 text-sm"
        />
        <button type="submit" disabled={create.isPending || !draft.trim()} className="btn-primary px-3" aria-label="Enviar comentário">
          <Send size={18} />
        </button>
      </form>
      <FormError error={create.error} />
    </div>
  )
}
