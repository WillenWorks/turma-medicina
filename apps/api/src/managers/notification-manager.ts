import { escapeHtml } from '../lib/html'
import { forCohort } from '../lib/cohort-url'
import { mailLabel } from '../lib/cohort-policy'
import { currentPolicy } from '../lib/tenant-context'
import { runDirect, type JobRunner } from '../lib/jobs'
import { APP_TIMEZONE, KIND_CATEGORY, localDateInZone, resolvePreferences, type NotificationKind, type NotificationResponse, type PaginationData } from '@turma/shared'
import type { CreateAnnouncementRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { retiredReminderSuffix } from '../lib/change-rules'
import { emailStatusFor, pushStatusFor, reminderWindowsDue, wantsReminder } from '../lib/channel-rules'
import { reminderKey, reminderKeyPrefix, withLeadership, type ReminderRef, type ReminderWindow } from '../lib/notification-rules'
import type { SessionEvents } from '../lib/realtime'
import type { DefaultCatalogRepository } from '../repositories/catalog-repository'
import type { DefaultNotificationRepository, Recipient } from '../repositories/notification-repository'
import type { UserRow } from '../repositories/types'
import type { Mailer } from './email-login-manager'
import type { PushManager } from './push-manager'

const HOUR_MS = 3_600_000
const EMAIL_BATCH = 40
const PUSH_BATCH = 100
const MAX_PUSH_ATTEMPTS = 3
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
  private pushRunning = false
  private remindersRunning = false

  constructor(
    private readonly repo: DefaultNotificationRepository,
    private readonly catalogRepo: DefaultCatalogRepository,
    private readonly mailer: Mailer,
    private readonly events: SessionEvents,
    private readonly siteUrl: string,
    private readonly push?: PushManager,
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
      await this.deliver(await this.groupRecipients(groupIds, excludeUserId), input)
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

  /** Só a liderança (ex.: denúncia nova no mural). */
  async notifyLeadership(excludeUserId: string | null, input: NotifyInput): Promise<void> {
    try {
      await this.deliver((await this.repo.leadership()).filter((r) => r.id !== excludeUserId), input)
    } catch (err) {
      this.log.error({ err }, `falha ao gerar avisos (${input.kind})`)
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

  private async groupRecipients(groupIds: (string | null)[], excludeUserId: string | null): Promise<Recipient[]> {
    const unique = [...new Set(groupIds)]
    const [leadership, ...audiences] = await Promise.all([this.repo.leadership(), ...unique.map((g) => this.repo.audience(g))])
    return withLeadership(audiences.flat(), leadership, excludeUserId)
  }

  /** Canal de cada pessoa (spec 0013): e-mail = publicador marcou E aluno não desligou; push = escolha do aluno. */
  private async deliver(recipients: Recipient[], input: NotifyInput, now = new Date()): Promise<void> {
    const category = KIND_CATEGORY[input.kind]
    const inserted = await this.repo.insertMany(
      recipients.map((r) => {
        const prefs = resolvePreferences(r.preferences).notifications
        const push = pushStatusFor({ wanted: prefs.push[category], configured: this.push?.enabled ?? false, now, quiet: prefs.quiet, timeZone: APP_TIMEZONE })
        return {
          userId: r.id,
          kind: input.kind,
          title: input.title,
          body: input.body ?? null,
          link: input.link ?? null,
          dedupeKey: input.dedupeKey ?? null,
          emailStatus: emailStatusFor(input.email ?? false, prefs.email[category]),
          pushStatus: push.status,
          pushAfter: push.after,
        }
      }),
    )
    for (const { userId } of inserted) {
      this.events.notify(userChannel(userId))
    }
    // Push sai logo, sem esperar a fila do minuto seguinte.
    if (inserted.some((n) => n.pushStatus === 'pending')) void this.runPushOutbox()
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

  /** `run` executa cada rodada (na API: uma vez por turma, no contexto dela — spec 0022). */
  start(run: JobRunner = runDirect): void {
    this.timers.push(setInterval(() => void run(() => this.runEmailOutbox()), OUTBOX_INTERVAL_MS))
    this.timers.push(setInterval(() => void run(() => this.runPushOutbox()), OUTBOX_INTERVAL_MS))
    this.timers.push(setInterval(() => void run(() => this.runReminders()), REMINDER_INTERVAL_MS))
    for (const t of this.timers) t.unref()
    void run(() => this.runReminders())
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
        const site = forCohort(this.siteUrl)
        const link = n.link ? `${site}${n.link}` : site
        try {
          await this.mailer.send(
            n.email,
            `${n.title} — ${mailLabel(currentPolicy())}`,
            `${n.title}\n\n${n.body ?? ''}\n\nAbrir no site: ${link}\n\nPara escolher quais avisos chegam por e-mail: Mais → Configurações → Notificações.`,
            `<p><strong>${escapeHtml(n.title)}</strong></p>${n.body ? `<p>${escapeHtml(n.body).replace(/\n/g, '<br>')}</p>` : ''}<p><a href="${link}">Abrir no site da turma</a></p><p style="color:#888;font-size:12px">Para escolher quais avisos chegam por e-mail: Mais → Configurações → Notificações.</p>`,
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

  /** Fila do push: pendentes e os que o silêncio noturno segurou até agora. */
  async runPushOutbox(now = new Date()): Promise<number> {
    if (!this.push?.enabled || this.pushRunning) return 0
    this.pushRunning = true
    let sent = 0
    try {
      for (const n of await this.repo.pushQueue(now, PUSH_BATCH)) {
        const unread = await this.repo.unreadCount(n.userId)
        const outcome = await this.push.sendToUser(n.userId, { title: n.title, body: n.body, link: n.link ?? '/avisos', tag: n.id, unread })
        if (outcome === 'sent') {
          await this.repo.markPush(n.id, 'sent', n.attempts + 1)
          sent++
        } else if (outcome === 'no_devices') {
          await this.repo.markPush(n.id, 'skipped', n.attempts)
        } else {
          await this.repo.markPush(n.id, n.attempts + 1 >= MAX_PUSH_ATTEMPTS ? 'failed' : 'pending', n.attempts + 1)
        }
      }
    } catch (err) {
      this.log.error({ err }, 'falha na fila de push')
    } finally {
      this.pushRunning = false
    }
    return sent
  }

  /** Lembretes à escolha de cada pessoa: 3 dias / 1 dia / manhã do dia (provas) e 1 dia / manhã do dia (tarefas). */
  async runReminders(now = new Date()): Promise<void> {
    if (this.remindersRunning) return
    this.remindersRunning = true
    try {
      // Desde 24 h atrás: provas de dia inteiro que começaram à meia-noite ainda têm o lembrete da manhã.
      const [exams, tasks] = await Promise.all([
        this.repo.upcomingExams(new Date(now.getTime() - 24 * HOUR_MS), new Date(now.getTime() + 72 * HOUR_MS)),
        this.repo.upcomingTasks(now, new Date(now.getTime() + 24 * HOUR_MS)),
      ])
      const today = localDateInZone(now, APP_TIMEZONE)
      const isToday = (d: Date) => localDateInZone(d, APP_TIMEZONE) === today

      for (const e of exams) {
        const windows = reminderWindowsDue(now, { ref: 'event', at: e.startsAt, allDay: e.allDay }, APP_TIMEZONE)
        if (windows.length === 0) continue
        const audience = await this.groupRecipients([e.groupId], null)
        const label = e.type === 'prova' ? 'Prova' : 'Entrega'
        for (const window of windows) {
          const when = window === '3d' ? 'Em 3 dias' : isToday(e.startsAt) ? 'Hoje' : 'Amanhã'
          await this.deliver(this.choosing(audience, 'event', window), {
            kind: 'reminder_event',
            title: `${when}: ${label} — ${e.title}`,
            body: formatWhen(e.startsAt, e.allDay),
            link: '/agenda',
            email: true,
            dedupeKey: reminderKey('event', e.id, window),
          }, now)
        }
      }

      for (const t of tasks) {
        if (!t.dueAt) continue
        const windows = reminderWindowsDue(now, { ref: 'task', at: t.dueAt, allDay: false }, APP_TIMEZONE)
        if (windows.length === 0) continue
        const done = await this.repo.usersWhoCompleted(t.id)
        const audience = (await this.repo.audience(t.groupId)).filter((u) => !done.has(u.id))
        for (const window of windows) {
          await this.deliver(this.choosing(audience, 'task', window), {
            kind: 'reminder_task',
            title: `Prazo ${isToday(t.dueAt) ? 'hoje' : 'amanhã'}: ${t.title}`,
            body: formatWhen(t.dueAt),
            link: '/tarefas',
            dedupeKey: reminderKey('task', t.id, window),
          }, now)
        }
      }
    } catch (err) {
      this.log.error({ err }, 'falha ao gerar lembretes')
    } finally {
      this.remindersRunning = false
    }
  }

  private choosing(audience: Recipient[], ref: ReminderRef, window: ReminderWindow): Recipient[] {
    return audience.filter((r) => wantsReminder(resolvePreferences(r.preferences).notifications.reminders, ref, window))
  }
}

