import { APP_TIMEZONE, type NotificationKind, type NotificationResponse, type PaginationData } from '@turma/shared'
import type { CreateAnnouncementRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { retiredReminderSuffix } from '../lib/change-rules'
import { dueReminders, reminderKey, reminderKeyPrefix, withLeadership, type ReminderRef } from '../lib/notification-rules'
import type { SessionEvents } from '../lib/realtime'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultNotificationRepository, Recipient } from '../repositories/notification-repository'
import type { UserRow } from '../repositories/types'
import type { Mailer } from './email-login-manager'

const HOUR_MS = 3_600_000
const EMAIL_BATCH = 40
const OUTBOX_INTERVAL_MS = 60_000
const REMINDER_INTERVAL_MS = 15 * 60_000

export interface NotifyInput {
  kind: NotificationKind
  title: string
  body?: string | null
  link?: string | null
  email?: boolean
  dedupeKey?: string
}

export const userChannel = (userId: string) => `user:${userId}`

/** "qui 10/12, 08:00" no fuso da turma. */
export function formatWhen(date: Date, allDay = false): string {
  const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIMEZONE, weekday: 'short' }).format(date).replace('.', '')
  const day = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIMEZONE, day: '2-digit', month: '2-digit' }).format(date)
  if (allDay) return `${weekday} ${day}`
  const time = new Intl.DateTimeFormat('pt-BR', { timeZone: APP_TIMEZONE, hour: '2-digit', minute: '2-digit' }).format(date)
  return `${weekday} ${day}, ${time}`
}

/**
 * Central de avisos: grava para cada aluno do público, avisa quem está com o site aberto
 * e põe na fila de e-mail quando o aviso é importante. Nunca derruba a ação que o originou.
 */
export class NotificationManager {
  private timers: NodeJS.Timeout[] = []
  private outboxRunning = false
  private remindersRunning = false

  constructor(
    private readonly repo: DefaultNotificationRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly mailer: Mailer,
    private readonly events: SessionEvents,
    private readonly siteUrl: string,
    private readonly log: { error: (obj: unknown, msg: string) => void; info: (msg: string) => void } = console,
  ) {}

  /**
   * Avisa o público de um grupo (nulo = período todo) e toda a liderança, que responde pela turma inteira.
   * Quem fez a ação não recebe.
   */
  notifyGroup(groupId: string | null, excludeUserId: string | null, input: NotifyInput): Promise<void> {
    return this.notifyGroups([groupId], excludeUserId, input)
  }

  /** Igual a `notifyGroup`, para vários públicos (ex.: turma antiga e nova numa edição), sem repetir ninguém. */
  async notifyGroups(groupIds: (string | null)[], excludeUserId: string | null, input: NotifyInput): Promise<void> {
    try {
      const unique = [...new Set(groupIds)]
      const [leadership, ...audiences] = await Promise.all([this.repo.leadership(), ...unique.map((g) => this.repo.audience(g))])
      await this.deliver(withLeadership(audiences.flat(), leadership, excludeUserId), input)
    } catch (err) {
      this.log.error({ err }, `falha ao gerar avisos (${input.kind})`)
    }
  }

  /** A data do item mudou: libera os lembretes para saírem de novo na nova data. */
  async resetReminders(ref: ReminderRef, id: string, now = new Date()): Promise<void> {
    try {
      await this.repo.retireDedupeKeys(reminderKeyPrefix(ref, id), retiredReminderSuffix(now))
    } catch (err) {
      this.log.error({ err }, 'falha ao reiniciar lembretes')
    }
  }

  async notifyStudents(studentIds: string[], excludeUserId: string | null, input: NotifyInput): Promise<void> {
    try {
      const recipients = (await this.repo.usersByStudentIds(studentIds)).filter((r) => r.id !== excludeUserId)
      await this.deliver(recipients, input)
    } catch (err) {
      this.log.error({ err }, `falha ao gerar avisos (${input.kind})`)
    }
  }

  private async deliver(recipients: Recipient[], input: NotifyInput): Promise<void> {
    const inserted = await this.repo.insertMany(
      recipients.map((r) => ({
        userId: r.id,
        kind: input.kind,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
        emailStatus: input.email && r.notifyEmail ? 'pending' : 'skipped',
      })),
    )
    for (const userId of inserted) {
      this.events.notify(userChannel(userId))
    }
  }

  async list(user: UserRow, offset: number, limit: number): Promise<PaginationData<NotificationResponse> & { unread: number }> {
    const [{ items, total }, unread] = await Promise.all([this.repo.list(user.id, offset, limit), this.repo.unreadCount(user.id)])
    return {
      items: items.map((n) => ({
        id: n.id,
        kind: n.kind as NotificationKind,
        title: n.title,
        body: n.body,
        link: n.link,
        read: n.readAt !== null,
        createdAt: n.createdAt.toISOString(),
      })),
      total,
      offset,
      limit,
      hasMore: offset + items.length < total,
      unread,
    }
  }

  unreadCount(user: UserRow) {
    return this.repo.unreadCount(user.id).then((unread) => ({ unread }))
  }

  async markRead(user: UserRow, ids: string[] | null) {
    await this.repo.markRead(user.id, ids)
    this.events.notify(userChannel(user.id))
    return { ok: true }
  }

  async setEmailPreference(user: UserRow, enabled: boolean) {
    await this.repo.setNotifyEmail(user.id, enabled)
    return { notifyEmail: enabled }
  }

  subscribe(userId: string, listener: () => void) {
    return this.events.subscribe(userChannel(userId), listener)
  }

  async announce(author: UserRow, input: CreateAnnouncementRequest) {
    if (input.groupId && !(await this.catalogRepo.groupExists(input.groupId))) {
      throw new AppError('VALIDATION', 'Turma não encontrada.', [{ field: 'group_id', message: 'não existe' }])
    }
    const id = await this.repo.insertAnnouncement({ title: input.title, body: input.body, groupId: input.groupId ?? null, sendEmail: input.sendEmail, createdBy: author.id })
    // Quem escreve também recebe: confirma que saiu e guarda o histórico.
    await this.notifyGroup(input.groupId ?? null, null, { kind: 'announcement', title: input.title, body: input.body, link: '/avisos', email: input.sendEmail })
    return { id }
  }

  // ---- Processos em segundo plano ------------------------------------------------

  start(): void {
    this.timers.push(setInterval(() => void this.runEmailOutbox(), OUTBOX_INTERVAL_MS))
    this.timers.push(setInterval(() => void this.runReminders(), REMINDER_INTERVAL_MS))
    for (const t of this.timers) t.unref()
    void this.runReminders()
  }

  stop(): void {
    for (const t of this.timers) clearInterval(t)
    this.timers = []
  }

  async runEmailOutbox(): Promise<number> {
    if (this.outboxRunning) return 0
    this.outboxRunning = true
    let sent = 0
    try {
      for (const n of await this.repo.pendingEmails(EMAIL_BATCH)) {
        const link = n.link ? `${this.siteUrl}${n.link}` : this.siteUrl
        try {
          await this.mailer.send(
            n.email,
            `${n.title} — Medicina 2026–2032`,
            `${n.title}\n\n${n.body ?? ''}\n\nAbrir no site: ${link}\n\nPara não receber estes e-mails: Mais → Perfil no site.`,
            `<p><strong>${escapeHtml(n.title)}</strong></p>${n.body ? `<p>${escapeHtml(n.body).replace(/\n/g, '<br>')}</p>` : ''}<p><a href="${link}">Abrir no site da turma</a></p><p style="color:#888;font-size:12px">Para não receber estes e-mails: Mais → Perfil no site.</p>`,
          )
          await this.repo.markEmailSent(n.id)
          sent++
        } catch (err) {
          await this.repo.markEmailFailed(n.id, n.attempts + 1)
          this.log.error({ err }, 'falha ao enviar e-mail de aviso')
        }
      }
    } catch (err) {
      this.log.error({ err }, 'falha na fila de e-mails')
    } finally {
      this.outboxRunning = false
    }
    return sent
  }

  async runReminders(now = new Date()): Promise<void> {
    if (this.remindersRunning) return
    this.remindersRunning = true
    try {
      const [exams, tasks] = await Promise.all([
        this.repo.upcomingExams(now, new Date(now.getTime() + 72 * HOUR_MS)),
        this.repo.upcomingTasks(now, new Date(now.getTime() + 24 * HOUR_MS)),
      ])
      const due = dueReminders(now, [
        ...exams.map((e) => ({ ref: 'event' as const, id: e.id, at: e.startsAt })),
        ...tasks.filter((t) => t.dueAt).map((t) => ({ ref: 'task' as const, id: t.id, at: t.dueAt as Date })),
      ])
      for (const r of due) {
        if (r.ref === 'event') {
          const e = exams.find((x) => x.id === r.id)
          if (!e) continue
          const label = e.type === 'prova' ? 'Prova' : 'Entrega'
          await this.notifyGroup(e.groupId, null, {
            kind: 'reminder_event',
            title: `${r.window === '1d' ? 'Amanhã' : 'Em 3 dias'}: ${label} — ${e.title}`,
            body: formatWhen(e.startsAt),
            link: '/agenda',
            email: true,
            dedupeKey: reminderKey('event', e.id, r.window),
          })
        } else {
          const t = tasks.find((x) => x.id === r.id)
          if (!t?.dueAt) continue
          const done = await this.repo.usersWhoCompleted(t.id)
          const audience = (await this.repo.audience(t.groupId)).filter((u) => !done.has(u.id))
          await this.deliver(audience, {
            kind: 'reminder_task',
            title: `Prazo amanhã: ${t.title}`,
            body: formatWhen(t.dueAt),
            link: '/tarefas',
            dedupeKey: reminderKey('task', t.id, r.window),
          })
        }
      }
    } catch (err) {
      this.log.error({ err }, 'falha ao gerar lembretes')
    } finally {
      this.remindersRunning = false
    }
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
