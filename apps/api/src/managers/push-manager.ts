import type { PushConfigResponse, PushDeviceResponse } from '@turma/shared'
import type { PushSubscribeRequest } from '@turma/shared/schemas'
import { AppError } from '../lib/errors'
import { deviceName } from '../lib/channel-rules'
import type { DefaultPushRepository } from '../repositories/push-repository'
import type { UserRow } from '../repositories/types'
import type { PushMessage, PushSender } from '../services/push-sender'

/** Depois de tantas falhas seguidas (sem ser 404/410), o aparelho é considerado perdido. */
const MAX_DEVICE_FAILURES = 5

export type SendOutcome = 'sent' | 'no_devices' | 'failed'

/** Aparelhos inscritos para push (spec 0013) e envio para todos os aparelhos de uma pessoa. */
export class PushManager {
  constructor(
    private readonly repo: DefaultPushRepository,
    private readonly sender: PushSender,
  ) {}

  get enabled() {
    return this.sender.enabled
  }

  config(): PushConfigResponse {
    return { enabled: this.sender.enabled, publicKey: this.sender.publicKey }
  }

  async subscribe(user: UserRow, input: PushSubscribeRequest, userAgent: string | undefined) {
    if (!this.sender.enabled) {
      throw new AppError('VALIDATION', 'As notificações no celular ainda não foram ativadas no servidor.')
    }
    const id = await this.repo.upsert({ userId: user.id, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth, deviceName: deviceName(userAgent) })
    return { id }
  }

  async devices(user: UserRow): Promise<PushDeviceResponse[]> {
    const rows = await this.repo.byUser(user.id)
    return rows.map((r) => ({ id: r.id, deviceName: r.deviceName, createdAt: r.createdAt.toISOString(), lastSuccessAt: r.lastSuccessAt?.toISOString() ?? null }))
  }

  async remove(user: UserRow, id: string) {
    if (!(await this.repo.removeOwned(user.id, id))) {
      throw new AppError('NOT_FOUND', 'Aparelho não encontrado.')
    }
    return { removed: true }
  }

  async test(user: UserRow) {
    const outcome = await this.sendToUser(user.id, {
      title: 'Notificações ativadas ✔',
      body: 'É assim que os avisos da turma vão aparecer neste aparelho.',
      link: '/configuracoes',
      tag: 'teste',
    })
    if (outcome === 'no_devices') throw new AppError('VALIDATION', 'Nenhum aparelho ativado. Toque em "Ativar neste aparelho" primeiro.')
    if (outcome === 'failed') throw new AppError('VALIDATION', 'Não deu para enviar agora. Tente de novo em instantes.')
    return { sent: true }
  }

  /** Manda para todos os aparelhos da pessoa; "sent" se ao menos um recebeu. Aparelho cancelado sai da lista. */
  async sendToUser(userId: string, message: PushMessage): Promise<SendOutcome> {
    if (!this.sender.enabled) return 'no_devices'
    const devices = await this.repo.byUser(userId)
    if (devices.length === 0) return 'no_devices'
    let delivered = false
    for (const d of devices) {
      const result = await this.sender.send(d, message)
      if (result === 'ok') {
        delivered = true
        await this.repo.markSuccess(d.id)
      } else if (result === 'gone') {
        await this.repo.remove(d.id)
      } else if ((await this.repo.markFailure(d.id)) >= MAX_DEVICE_FAILURES) {
        await this.repo.remove(d.id)
      }
    }
    if (delivered) return 'sent'
    // Todos cancelados: para a fila é como não ter aparelho.
    return (await this.repo.byUser(userId)).length === 0 ? 'no_devices' : 'failed'
  }
}
