import { Ban, BookOpen, CalendarClock, ChevronRight, GraduationCap, Leaf, MapPin, User } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EVENT_TYPE_LABELS, SLOT_KIND_LABELS, wearItemsText, type AgendaItem, type EventType, type SlotKind } from '@turma/shared'
import { formatTime } from '../lib/dates'
import { EventDetailDialog } from './EventDetailDialog'
import { WearItemsBadge } from './WearItems'

const DEFAULT_COLOR = '#1F8A74'

function typeLabel(item: AgendaItem) {
  return item.source === 'slot' ? SLOT_KIND_LABELS[item.type as SlotKind] : EVENT_TYPE_LABELS[item.type as EventType]
}

function Icon({ item }: { item: AgendaItem }) {
  if (item.type === 'area_verde') return <Leaf size={16} aria-hidden />
  if (item.type === 'prova' || item.type === 'trabalho') return <GraduationCap size={16} aria-hidden />
  if (item.source === 'slot') return <BookOpen size={16} aria-hidden />
  return <CalendarClock size={16} aria-hidden />
}

/** `fill`: ocupa a altura do bloco na linha do tempo (visão Dia), cortando o que não couber. */
export function AgendaItemCard({ item, compact = false, fill = false }: { item: AgendaItem; compact?: boolean; fill?: boolean }) {
  const color = item.color ?? DEFAULT_COLOR
  const isExam = item.type === 'prova'
  const label = typeLabel(item)
  // Na grade compacta o nome curto cabe melhor ("Anatomia" em vez de "Anatomia Humana").
  const title = compact && item.source === 'slot' && item.disciplineShortName ? item.disciplineShortName : item.title
  const showTitle = title !== label
  const time = item.allDay ? 'Dia todo' : `${formatTime(item.startsAt)}${item.endsAt ? `–${formatTime(item.endsAt)}` : ''}`

  const [open, setOpen] = useState(false)
  const cancelled = item.status === 'cancelada'
  const wear = wearItemsText(item.wearItems)
  const card = (
    <article
      className={`card relative overflow-hidden pl-4 ${fill ? 'h-full' : ''} ${isExam ? 'ring-2 ring-gold-500' : ''} ${cancelled ? 'opacity-70' : ''} ${compact ? (fill ? 'py-1 pr-2' : 'py-2 pr-2') : 'py-3 pr-28'} ${!compact && item.slotId ? 'min-h-[4.5rem]' : ''}`}
      aria-label={`${label}: ${item.title}, ${time}`}
    >
      <span className="absolute inset-y-0 left-0 w-1.5" style={{ backgroundColor: color }} aria-hidden />
      <div className="flex flex-col gap-0.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase" style={{ color }}>
          <Icon item={item} />
          <span className="truncate">{label}</span>
          {cancelled && !compact && (
            <span className="flex items-center gap-1 rounded bg-danger/10 px-1.5 py-0.5 text-[10px] text-danger">
              <Ban size={10} aria-hidden /> cancelada
            </span>
          )}
          {item.visibility === 'pessoal' && <span className="rounded bg-parchment px-1.5 py-0.5 text-[10px] text-ink-muted normal-case">só você</span>}
          {compact && (
            <time className="ml-auto shrink-0 tabular-nums text-brand normal-case" dateTime={item.startsAt}>
              {time}
            </time>
          )}
        </p>
        {showTitle && <h3 className={`font-sans font-semibold break-words text-ink ${cancelled ? 'line-through' : ''} ${compact ? 'text-sm leading-snug' : 'text-base'}`}>{title}</h3>}
        {cancelled && compact && (
          <span className="flex items-center gap-1 text-[10px] font-bold tracking-wide text-danger uppercase">
            <Ban size={10} aria-hidden /> cancelada
          </span>
        )}
        {!cancelled && <WearItemsBadge items={item.wearItems} small={compact} />}
        {!compact && (
          <time className="absolute top-3 right-3 text-sm font-semibold tabular-nums text-brand" dateTime={item.startsAt}>
            {time}
          </time>
        )}
      </div>
      {!compact && (item.professorName || item.roomName || item.groupCode) && (
        <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-muted">
          {item.professorName && (
            <li className="flex items-center gap-1">
              <User size={14} aria-hidden />
              {item.professorName}
            </li>
          )}
          {item.roomName && (
            <li className="flex items-center gap-1">
              <MapPin size={14} aria-hidden />
              {item.roomName}
            </li>
          )}
          {item.groupCode && <li className="rounded-full bg-teal-100 px-2 text-xs font-semibold leading-5 text-brand">Turma {item.groupCode}</li>}
        </ul>
      )}
      {!compact && item.description && <p className="mt-1.5 text-sm whitespace-pre-line text-ink">{item.description}</p>}
      {!compact && item.slotId && <ChevronRight size={18} className="absolute right-3 bottom-3 text-ink-muted" aria-hidden />}
    </article>
  )

  if (item.source === 'event') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`block w-full rounded-[var(--radius-card)] text-left transition-transform hover:-translate-y-0.5 ${fill ? 'h-full' : ''}`}
          aria-label={`Abrir: ${item.title}, ${time}${wear ? `, vestir ou levar: ${wear}` : ''}`}
        >
          {card}
        </button>
        {open && <EventDetailDialog item={item} onClose={() => setOpen(false)} />}
      </>
    )
  }
  if (!item.slotId || !item.sessionDate) return card
  return (
    <Link
      to={`/aula?slot=${item.slotId}&data=${item.sessionDate}`}
      className={`block rounded-[var(--radius-card)] transition-transform hover:-translate-y-0.5 ${fill ? 'h-full' : ''}`}
      aria-label={`Abrir aula: ${item.title}, ${time}${cancelled ? ', cancelada' : wear ? `, vestir ou levar: ${wear}` : ''}`}
    >
      {card}
    </Link>
  )
}
