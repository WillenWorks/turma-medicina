import { EventEmitter } from 'node:events'

/**
 * Avisa quem está com a tela da aula aberta que os grupos mudaram.
 * Em memória: basta para uma instância da API. Com várias instâncias, trocar por Postgres LISTEN/NOTIFY.
 */
export class SessionEvents {
  private readonly emitter = new EventEmitter().setMaxListeners(0)

  notify(sessionId: string): void {
    this.emitter.emit(sessionId)
  }

  subscribe(sessionId: string, listener: () => void): () => void {
    this.emitter.on(sessionId, listener)
    return () => this.emitter.off(sessionId, listener)
  }
}
