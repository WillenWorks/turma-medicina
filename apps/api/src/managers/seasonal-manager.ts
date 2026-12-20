import { SEASONAL_MODAL_DAYS, type SeasonalMessageResponse, type SiteSettingsResponse } from '@turma/shared'
import type { SaveSeasonalMessageRequest, SiteSettingsRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { isEditable, isSchedulable, parseSeasonalTheme } from '../lib/seasonal-rules'
import type { DefaultSeasonalRepository, SeasonalMessageRow } from '../repositories/seasonal-repository'
import type { UserRow } from '../repositories/types'
import type { NotificationManager } from './notification-manager'
import type { PushManager } from './push-manager'

const THEME_KEY = 'seasonal_theme'
const PUBLISH_INTERVAL_MS = 60_000
const DAY_MS = 86_400_000

function toResponse(m: SeasonalMessageRow): SeasonalMessageResponse {
  return {
    id: m.id,
    title: m.title,
    body: m.body,
    publishAt: m.publishAt.toISOString(),
    showModal: m.showModal,
    sendEmail: m.sendEmail,
    publishedAt: m.publishedAt?.toISOString() ?? null,
  }
}

/**
 * Datas especiais (spec 0032): o tema sazonal do site (neve de Natal) e as mensagens programadas, que no horário
 * marcado viram um aviso para a turma toda (sino, push conforme a escolha de cada um, e-mail se marcado) e abrem
 * uma vez como janela em cada aparelho.
 */
export class SeasonalManager {
  private timer: NodeJS.Timeout | null = null
  private running = false

  constructor(
    private readonly repo: DefaultSeasonalRepository,
    private readonly notifications: NotificationManager,
    private readonly push: PushManager,
    private readonly log: { error: (obj: unknown, msg: string) => void; info: (msg: string) => void } = console,
  ) {}

  async settings(): Promise<SiteSettingsResponse> {
    return { seasonalTheme: parseSeasonalTheme(await this.repo.getSetting(THEME_KEY)) }
  }

  async saveSettings(admin: UserRow, input: SiteSettingsRequest): Promise<SiteSettingsResponse> {
    await this.repo.setSetting(THEME_KEY, input.seasonalTheme, admin.id)
    return this.settings()
  }

  async list(): Promise<SeasonalMessageResponse[]> {
    return (await this.repo.list()).map(toResponse)
  }

  /** Mensagens que ainda abrem como janela (o site guarda em cookie quais já foram vistas no aparelho). */
  async current(now = new Date()): Promise<SeasonalMessageResponse[]> {
    return (await this.repo.recentModals(new Date(now.getTime() - SEASONAL_MODAL_DAYS * DAY_MS))).map(toResponse)
  }

  async create(admin: UserRow, input: SaveSeasonalMessageRequest, now = new Date()) {
    const publishAt = this.checkPublishAt(input.publishAt, now)
    const id = await this.repo.insert({ title: input.title, body: input.body, publishAt, showModal: input.showModal, sendEmail: input.sendEmail, createdBy: admin.id })
    return { id }
  }

  async update(id: string, input: SaveSeasonalMessageRequest, now = new Date()) {
    await this.findEditable(id)
    const publishAt = this.checkPublishAt(input.publishAt, now)
    const ok = await this.repo.updateUnpublished(id, { title: input.title, body: input.body, publishAt, showModal: input.showModal, sendEmail: input.sendEmail })
    if (!ok) throw new AppError('CONFLICT', 'Esta mensagem acabou de sair e não pode mais ser alterada.')
    return { ok: true }
  }

  /** Cancela antes de sair (soft delete). Depois de publicada vira aviso, que não se apaga. */
  async remove(id: string) {
    await this.findEditable(id)
    const ok = await this.repo.updateUnpublished(id, { deletedAt: new Date() })
    if (!ok) throw new AppError('CONFLICT', 'Esta mensagem acabou de sair e não pode mais ser cancelada.')
    return { ok: true }
  }

  /** Prévia do push só no aparelho de quem pede (o admin), sem gravar aviso para ninguém. */
  async previewPush(admin: UserRow, id: string) {
    const msg = await this.repo.find(id)
    if (!msg) throw new AppError('NOT_FOUND', 'Mensagem não encontrada.')
    if (!this.push.enabled) throw new AppError('VALIDATION', 'As notificações no celular não estão configuradas neste servidor.')
    const outcome = await this.push.sendToUser(admin.id, { title: msg.title, body: msg.body, link: '/avisos', tag: `previa-${msg.id}`, unread: 0 })
    if (outcome === 'no_devices') throw new AppError('VALIDATION', 'Nenhum aparelho seu com notificações ligadas. Ative em Mais → Configurações → Notificações.')
    return { ok: outcome === 'sent' }
  }

  // ---- Publicação no horário -----------------------------------------------------

  start(): void {
    this.timer = setInterval(() => void this.publishDue(), PUBLISH_INTERVAL_MS)
    this.timer.unref()
    void this.publishDue()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Publica o que chegou na hora. Cada mensagem é reservada antes (claim), então sai uma vez só. */
  async publishDue(now = new Date()): Promise<number> {
    if (this.running) return 0
    this.running = true
    let published = 0
    try {
      for (const msg of await this.repo.due(now)) {
        if (!(await this.repo.claim(msg.id, now))) continue
        try {
          const { id } = await this.notifications.publishAnnouncement(msg.createdBy, { title: msg.title, body: msg.body, groupId: null, sendEmail: msg.sendEmail })
          await this.repo.setAnnouncement(msg.id, id)
        } catch (err) {
          // Não gravou o aviso: devolve para a fila e tenta de novo no próximo minuto.
          await this.repo.unclaim(msg.id)
          throw err
        }
        this.log.info(`mensagem programada publicada: ${msg.title}`)
        published++
      }
    } catch (err) {
      this.log.error({ err }, 'falha ao publicar mensagens programadas')
    } finally {
      this.running = false
    }
    return published
  }

  private async findEditable(id: string): Promise<SeasonalMessageRow> {
    const msg = await this.repo.find(id)
    if (!msg) throw new AppError('NOT_FOUND', 'Mensagem não encontrada.')
    if (!isEditable(msg)) throw new AppError('CONFLICT', 'Esta mensagem já saiu como aviso e não pode mais ser alterada.')
    return msg
  }

  private checkPublishAt(value: string, now: Date): Date {
    const publishAt = new Date(value)
    if (!isSchedulable(publishAt, now)) {
      throw new AppError('VALIDATION', 'Escolha um horário no futuro.', [{ field: 'publish_at', message: 'precisa estar no futuro' }])
    }
    return publishAt
  }
}
