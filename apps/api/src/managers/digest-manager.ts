import { forCohort } from '../lib/cohort-url'
import { mailLabel } from '../lib/cohort-policy'
import { currentPolicy } from '../lib/tenant-context'
import { runDirect, type JobRunner } from '../lib/jobs'
import { addDays, APP_TIMEZONE, localDateInZone, localToUtc, resolvePreferences } from '@turma/shared'
import { digestSummary, isDigestTime } from '../lib/channel-rules'
import type { DefaultNotificationRepository } from '../repositories/notification-repository'
import type { DefaultUserRepository } from '../repositories/user-repository'
import type { AgendaManager } from './agenda-manager'
import type { Mailer } from './email-login-manager'
import type { PushManager } from './push-manager'
import type { TaskManager } from './task-manager'

const RUN_INTERVAL_MS = 15 * 60_000
const TASKS_LOOKUP_LIMIT = 100

/**
 * Resumo diário das 20:00 (spec 0013): "Amanhã (qua 09/12): 3 aulas · Prova …" + avisos que a pessoa
 * pediu para receber por e-mail só no resumo. No máximo um por pessoa por dia.
 */
export class DigestManager {
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(
    private readonly repo: DefaultNotificationRepository,
    private readonly users: DefaultUserRepository,
    private readonly agendaManager: AgendaManager,
    private readonly taskManager: TaskManager,
    private readonly mailer: Mailer,
    private readonly push: PushManager,
    private readonly siteUrl: string,
    private readonly log: { error: (obj: unknown, msg: string) => void } = console,
  ) {}

  /** `run` executa cada rodada (na API: uma vez por turma, no contexto dela — spec 0022). */
  start(runner: JobRunner = runDirect): void {
    this.timer = setInterval(() => void runner(() => this.run()), RUN_INTERVAL_MS)
    this.timer.unref()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  async run(now = new Date()): Promise<number> {
    if (this.running || !isDigestTime(now, APP_TIMEZONE)) return 0
    this.running = true
    let sent = 0
    try {
      const today = localDateInZone(now, APP_TIMEZONE)
      for (const candidate of await this.repo.digestCandidates(today)) {
        try {
          if (await this.sendTo(candidate, today)) sent++
        } catch (err) {
          // Uma pessoa com problema não impede o resumo das outras.
          this.log.error({ err, userId: candidate.id }, 'falha ao montar resumo diário')
        }
      }
    } catch (err) {
      this.log.error({ err }, 'falha no resumo diário')
    } finally {
      this.running = false
    }
    return sent
  }

  private async sendTo(candidate: { id: string; email: string; preferences: unknown }, today: string): Promise<boolean> {
    const prefs = resolvePreferences(candidate.preferences).notifications
    const held = await this.repo.heldForDigest(candidate.id)
    const wantsTomorrow = prefs.digest.tomorrow
    if (!wantsTomorrow && held.length === 0) return false

    const summary = wantsTomorrow
      ? await this.tomorrowSummary(candidate.id, addDays(today, 1), held.map((h) => h.title))
      : { headline: 'Avisos de hoje', lines: held.map((h) => h.title) }
    // Marca antes de enviar: se algo falhar no meio, ninguém recebe o resumo duas vezes.
    await this.repo.setLastDigest(candidate.id, today)
    if (!summary) return false

    // Avisos guardados para o resumo são e-mails: saem por e-mail mesmo se o resumo de amanhã for só push.
    if ((wantsTomorrow && prefs.digest.email) || held.length > 0) {
      const site = forCohort(this.siteUrl)
      await this.mailer.send(candidate.email, `Resumo — ${mailLabel(currentPolicy())}`, textBody(summary, site), htmlBody(summary, site))
      await this.repo.markDigested(held.map((h) => h.id))
    }
    if (wantsTomorrow && prefs.digest.push) {
      await this.push.sendToUser(candidate.id, { title: 'Resumo de amanhã', body: summary.headline, link: '/agenda', tag: `resumo-${today}` })
    }
    return true
  }

  private async tomorrowSummary(userId: string, tomorrow: string, held: string[]) {
    const user = await this.users.byId(userId)
    if (!user) return null
    const from = localToUtc(tomorrow, '00:00', APP_TIMEZONE)
    const to = localToUtc(addDays(tomorrow, 1), '00:00', APP_TIMEZONE)
    const [agenda, tasks] = await Promise.all([
      this.agendaManager.agenda(user, from, to),
      this.taskManager.list(user, { filter: 'pendentes', scope: 'mine', offset: 0, limit: TASKS_LOOKUP_LIMIT }),
    ])
    return digestSummary({
      tomorrow,
      classes: agenda.filter((i) => i.source === 'slot' && i.status !== 'cancelada').length,
      events: agenda.filter((i) => i.source === 'event').map((i) => ({ type: i.type, title: i.title, startsAt: new Date(i.startsAt), allDay: i.allDay })),
      tasks: tasks.items
        .filter((t) => t.dueAt && localDateInZone(new Date(t.dueAt), APP_TIMEZONE) === tomorrow)
        .map((t) => ({ title: t.title, dueAt: new Date(t.dueAt as string) })),
      held,
      timeZone: APP_TIMEZONE,
    })
  }
}

function textBody(s: { headline: string; lines: string[] }, site: string) {
  const extra = s.lines.length ? `\n\nAvisos:\n${s.lines.map((l) => `• ${l}`).join('\n')}` : ''
  return `${s.headline}${extra}\n\nAbrir a agenda: ${site}/agenda\n\nPara mudar o resumo: Mais → Configurações → Notificações.`
}

function htmlBody(s: { headline: string; lines: string[] }, site: string) {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const list = s.lines.length ? `<p><strong>Avisos</strong></p><ul>${s.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''
  return `<p><strong>${esc(s.headline)}</strong></p>${list}<p><a href="${site}/agenda">Abrir a agenda</a></p><p style="color:#888;font-size:12px">Para mudar o resumo: Mais → Configurações → Notificações.</p>`
}
