import { Clock, Copy, MapPin, Pencil, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { canPublish, EVENT_TYPE_LABELS, wearItemsText, type AgendaItem, type EventType } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { useUndoableDelete } from '../lib/useUndoableDelete'
import { formatDayLong, formatTime, localDateOf } from '../lib/dates'
import { ChangeHistory } from './ChangeHistory'
import { CommentThread } from './CommentThread'
import { WhatsAppButton } from './WhatsAppButton'
import { Dialog, FormError } from './Dialog'
import { EventFormDialog } from './EventFormDialog'
import { WearItemsBadge } from './WearItems'

export function EventDetailDialog({ item, onClose }: { item: AgendaItem; onClose: () => void }) {
  const { data: me } = useMe()
  const personal = item.visibility === 'pessoal'
  // Na agenda, todo compromisso pessoal visível é do próprio usuário; os da turma, só quem publica edita/apaga.
  const canChange = personal || (me ? canPublish(me.user.role) : false)
  const [mode, setMode] = useState<'view' | 'edit' | 'duplicate'>('view')
  const remove = useUndoableDelete('events', onClose)

  if (mode !== 'view' && me) {
    return (
      <EventFormDialog
        event={mode === 'edit' ? item : null}
        template={mode === 'duplicate' ? item : null}
        role={me.user.role}
        defaultDate={localDateOf(item.startsAt)}
        onClose={() => setMode('view')}
        onSaved={onClose}
      />
    )
  }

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
      {wearItemsText(item.wearItems) && (
        <p className="mt-2">
          <WearItemsBadge items={item.wearItems} />
        </p>
      )}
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

      <ChangeHistory type="event" id={item.id} />

      <FormError error={remove.error} />
      {canChange && (
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setMode('duplicate')} className="btn-ghost">
            <Copy size={16} aria-hidden /> Duplicar
          </button>
          <button type="button" onClick={() => setMode('edit')} className="btn-ghost">
            <Pencil size={16} aria-hidden /> Editar
          </button>
          <button
            type="button"
            onClick={() => window.confirm(`Apagar "${item.title}"?`) && remove.mutate({ id: item.id, label: `Removido da agenda: ${item.title}` })}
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
