import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, BellOff, CalendarClock, CheckCheck, GraduationCap, ListChecks, Megaphone, MessagesSquare, ShieldAlert, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { canPublish, type GroupResponse, type NotificationKind, type NotificationResponse } from '@turma/shared'
import { useMe } from '../auth/useMe'
import { Dialog, FormError } from '../components/Dialog'
import { EmptyState, ErrorState, Skeleton } from '../components/States'
import { useToast } from '../components/Toasts'
import { WhatsAppButton } from '../components/WhatsAppButton'
import { api } from '../lib/api'
import { NOTIFICATIONS_KEY, useNotificationsList } from '../lib/useNotifications'

const ICONS: Record<NotificationKind, typeof Bell> = {
  announcement: Megaphone,
  event_created: GraduationCap,
  event_updated: CalendarClock,
  task_created: ListChecks,
  task_updated: ListChecks,
  session_changed: CalendarClock,
  group_added: Users,
  reminder_event: Bell,
  reminder_task: ListChecks,
  wall_post: MessagesSquare,
  wall_reply: MessagesSquare,
  wall_moderation: ShieldAlert,
  wall_group: Users,
}

function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'agora'
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`
  if (diff < 86400) return `há ${Math.floor(diff / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
}

export function NotificationsPage() {
  const { data: me } = useMe()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const list = useNotificationsList()
  const [composing, setComposing] = useState(false)
  const read = useMutation({
    mutationFn: (ids: string[] | null) => api.post('/notifications/read', { ids }),
    onSettled: () => qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
  })

  function open(n: NotificationResponse) {
    if (!n.read) read.mutate([n.id])
    if (n.link && n.link !== '/avisos') navigate(n.link)
  }

  return (
    <div className="max-w-3xl">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl md:text-4xl">Avisos</h1>
          <p className="text-ink-muted">{list.data?.unread ? `${list.data.unread} não lido(s)` : 'Tudo em dia.'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(list.data?.unread ?? 0) > 0 && (
            <button type="button" onClick={() => read.mutate(null)} className="btn-ghost border border-line text-sm">
              <CheckCheck size={16} aria-hidden /> Marcar todos como lidos
            </button>
          )}
          {me && canPublish(me.user.role) && (
            <button type="button" onClick={() => setComposing(true)} className="btn-primary">
              <Megaphone size={18} aria-hidden /> Enviar aviso
            </button>
          )}
        </div>
      </header>

      {list.isLoading && <Skeleton lines={4} />}
      {list.isError && <ErrorState error={list.error} onRetry={() => void list.refetch()} />}
      {list.data?.items.length === 0 && (
        <EmptyState title="Nenhum aviso ainda" icon={<BellOff size={28} />}>
          Provas novas, aulas canceladas, tarefas e lembretes aparecem aqui.
        </EmptyState>
      )}

      <ul className="space-y-2">
        {list.data?.items.map((n) => {
          const Icon = ICONS[n.kind] ?? Bell
          return (
            <li key={n.id} className={`card flex gap-3 p-3 ${n.read ? '' : 'border-gold-500/60 bg-gold-100/30'}`}>
              <span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full ${n.read ? 'bg-parchment text-ink-muted' : 'bg-emerald-800 text-gold-300'}`}>
                <Icon size={18} aria-hidden />
              </span>
              <button type="button" onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                <p className={`break-words ${n.read ? 'text-ink' : 'font-semibold text-brand-strong'}`}>{n.title}</p>
                {n.body && <p className="mt-0.5 text-sm whitespace-pre-line text-ink-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-ink-muted">{timeAgo(n.createdAt)}</p>
              </button>
              {n.kind === 'announcement' && <WhatsAppButton compact title={n.title} body={n.body} path="/avisos" />}
              {!n.read && <span className="mt-2 size-2.5 shrink-0 rounded-full bg-gold-500" aria-label="não lido" />}
            </li>
          )
        })}
      </ul>

      {composing && <AnnouncementDialog onClose={() => setComposing(false)} />}
    </div>
  )
}

function AnnouncementDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const groups = useQuery({ queryKey: ['groups'], queryFn: () => api.get<GroupResponse[]>('/groups') })
  const [sent, setSent] = useState<{ title: string; body: string } | null>(null)
  const send = useMutation({
    mutationFn: (body: { title: string; body: string; groupId: string | null; sendEmail: boolean }) => api.post('/announcements/create', body),
    onSuccess: async (_r, v) => {
      await qc.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
      toast({ title: 'Aviso enviado', body: v.sendEmail ? 'No site agora; os e-mails saem em até 1 minuto.' : 'Já está no site de todos.' })
      setSent({ title: v.title, body: v.body })
    },
  })

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    send.mutate({
      title: String(f.get('title')).trim(),
      body: String(f.get('body')).trim(),
      groupId: String(f.get('groupId') ?? '') || null,
      sendEmail: f.get('sendEmail') === 'on',
    })
  }

  return (
    <Dialog open onClose={onClose} title={sent ? 'Aviso enviado' : 'Enviar aviso à turma'}>
      {sent ? (
        <div>
          <p>Todos já veem o aviso no site. Quer postar também no grupo da turma?</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">Fechar</button>
            <WhatsAppButton title={sent.title} body={sent.body} path="/avisos" />
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-3">
          <div>
            <label className="label" htmlFor="an-title">Título</label>
            <input id="an-title" name="title" required maxLength={150} className="field" placeholder="Ex.: Reunião da turma na quinta" />
          </div>
          <div>
            <label className="label" htmlFor="an-body">Mensagem</label>
            <textarea id="an-body" name="body" required rows={5} maxLength={3000} className="field py-2" />
          </div>
          <div>
            <label className="label" htmlFor="an-group">Para quem</label>
            <select id="an-group" name="groupId" className="field" defaultValue="">
              <option value="">Toda a turma (A e B)</option>
              {groups.data
                ?.filter((g) => g.kind !== 'periodo')
                .map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
            </select>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="sendEmail" className="size-5 accent-emerald-700" />
            Enviar também por e-mail (quem não desligou)
          </label>
          <FormError error={send.error} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">Cancelar</button>
            <button type="submit" disabled={send.isPending} className="btn-primary">{send.isPending ? 'Enviando…' : 'Enviar'}</button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
