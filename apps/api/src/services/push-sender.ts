import { sendNotification } from 'web-push'

export interface PushTarget {
  endpoint: string
  p256dh: string
  auth: string
}

/** O que o service worker recebe (public/sw.js, evento "push"). */
export interface PushMessage {
  title: string
  body: string | null
  link: string
  tag: string
  unread?: number
}

/** gone = o navegador cancelou a inscrição (404/410): remover o aparelho. */
export type PushResult = 'ok' | 'gone' | 'error'

export interface PushSender {
  readonly enabled: boolean
  readonly publicKey: string
  send(target: PushTarget, message: PushMessage): Promise<PushResult>
}

const TTL_SECONDS = 24 * 60 * 60
const TIMEOUT_MS = 10_000

export class WebPushSender implements PushSender {
  readonly enabled = true

  constructor(
    readonly publicKey: string,
    private readonly privateKey: string,
    private readonly subject: string,
    private readonly log: { error: (obj: unknown, msg: string) => void } = console,
  ) {}

  async send(target: PushTarget, message: PushMessage): Promise<PushResult> {
    try {
      await sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(message), {
        TTL: TTL_SECONDS,
        urgency: 'high',
        timeout: TIMEOUT_MS,
        vapidDetails: { subject: this.subject, publicKey: this.publicKey, privateKey: this.privateKey },
      })
      return 'ok'
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) return 'gone'
      this.log.error({ err, status }, 'falha ao enviar push')
      return 'error'
    }
  }
}

/** Sem chaves VAPID configuradas: push desligado (a tela de Configurações explica). */
export class DisabledPushSender implements PushSender {
  readonly enabled = false
  readonly publicKey = ''
  send(): Promise<PushResult> {
    return Promise.resolve('error')
  }
}
