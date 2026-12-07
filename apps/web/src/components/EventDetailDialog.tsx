import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, MapPin, Trash2, Users } from 'lucide-react'
import { canPublish, EVENT_TYPE_LABELS, type AgendaItem, type EventType } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { api } from '../lib/api'
import { formatDayLong, formatTime, localDateOf } from '../lib/dates'
import { CommentThread } from './CommentThread'
import { WhatsAppButton } from './WhatsAppButton'
import { Dialog, FormError } from './Dialog'

export function EventDetailDialog({ item, onClose }: { item: AgendaItem; onClose: () => void }) {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const personal = item.visibility === 'pessoal'
  // Na agenda, todo compromisso pessoal visível é do próprio usuário; os da turma, só quem publica apaga.
  const canDelete = personal || (me ? canPublish(me.user.role) : false)

  const remove = useMutation({
    mutationFn: () => api.post('/events/delete', undefined, { id: item.id }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['agenda'] })
      onClose()
    },
  })

  return (
    <Dialog open onClose={onClose} title={item.title}>
      <p className="-mt-2 mb-3 text-xs font-bold tracking-wide text-gold-700 uppercase">
        {EVENT_TYPE_LABELS[item.type as EventType]}
        {personal && ' · só você vê'}
      </p>
      <ul className="space-y-1 text-sm">
        <li className="flex items-center gap-2">
          <Clock size={16} className="text-ink-muted" aria-hidden />
          <span className="first-letter:uppercase">{formatDayLong(localDateOf(item.startsAt))}</span>
          {!item.allDay && (
            <span className="font-semibold">
              {formatTime(item.startsAt)}
              {item.endsAt && `–${formatTime(item.endsAt)}`}
            </span>
          )}
        </li>
        {item.roomName && (
          <li className="flex items-center gap-2">
            <MapPin size={16} className="text-ink-muted" aria-hidden /> {item.roomName}
          </li>
        )}
        {!personal && (
          <li className="flex items-center gap-2">
            <Users size={16} className="text-ink-muted" aria-hidden /> {item.groupCode ? `Turma ${item.groupCode}` : 'Todos'}
            {item.disciplineShortName && ` · ${item.disciplineShortName}`}
          </li>
        )}
      </ul>
      {item.description && <p className="mt-3 whitespace-pre-line">{item.description}</p>}
      {!personal && (
        <div className="mt-3">
          <WhatsAppButton
            title={`${EVENT_TYPE_LABELS[item.type as EventType]}: ${item.title}`}
            when={`${formatDayLong(localDateOf(item.startsAt))}${item.allDay ? '' : `, ${formatTime(item.startsAt)}`}`}
            body={item.description}
            path="/agenda"
          />
        </div>
      )}

      {!personal && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 font-sans text-sm font-bold tracking-wide text-ink-muted uppercase">Conversa</h3>
          <CommentThread targetType="event" targetId={item.id} placeholder="Dúvidas sobre esta prova/evento…" />
        </div>
      )}

      <FormError error={remove.error} />
      {canDelete && (
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => window.confirm(`Apagar "${item.title}"?`) && remove.mutate()}
            disabled={remove.isPending}
            className="btn-ghost text-danger"
          >
            <Trash2 size={16} aria-hidden /> Apagar
          </button>
        </div>
      )}
    </Dialog>
  )
}
