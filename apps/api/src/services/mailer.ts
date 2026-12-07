import nodemailer from 'nodemailer'
import { AppError } from '../lib/errors'
import type { Mailer } from '../managers/email-login-manager'

const SEND_FAILED = 'Não foi possível enviar o e-mail agora. Tente de novo em instantes.'
/** Ninguém espera 2 minutos por um código: falha rápido e o aluno tenta de novo. */
const SEND_TIMEOUT_MS = 15_000
const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email'

export interface SmtpConfig {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

/** "Nome <email@x>" → { name, email }; "email@x" → { email }. */
export function parseSender(from: string): { name: string | undefined; email: string } {
  const match = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/)
  if (match?.[2]) {
    return { name: match[1]?.trim() || undefined, email: match[2].trim() }
  }
  return { name: undefined, email: from.trim() }
}

/**
 * Envio pela API HTTPS do Brevo. Preferido em hospedagem gratuita (ex.: Render),
 * que costuma bloquear as portas SMTP de saída (25/465/587).
 */
export class BrevoApiMailer implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {}

  async send(to: string, subject: string, text: string, html?: string): Promise<void> {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: { 'api-key': this.apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: parseSender(this.from), to: [{ email: to }], subject, textContent: text, htmlContent: html }),
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    }).catch((err: unknown) => {
      throw new AppError('EMAIL_UNAVAILABLE', SEND_FAILED, undefined, err)
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      throw new AppError('EMAIL_UNAVAILABLE', SEND_FAILED, undefined, new Error(`Brevo ${response.status}: ${detail}`))
    }
  }
}

export class SmtpMailer implements Mailer {
  private readonly transport

  constructor(private readonly config: SmtpConfig) {
    this.transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
      connectionTimeout: SEND_TIMEOUT_MS,
      greetingTimeout: SEND_TIMEOUT_MS,
      socketTimeout: SEND_TIMEOUT_MS,
    })
  }

  async send(to: string, subject: string, text: string, html?: string): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, to, subject, text, html }).catch((err: unknown) => {
      throw new AppError('EMAIL_UNAVAILABLE', SEND_FAILED, undefined, err)
    })
  }
}

/** Desenvolvimento sem SMTP: o código aparece no terminal da API. */
export class ConsoleMailer implements Mailer {
  constructor(private readonly log: (msg: string) => void) {}

  async send(to: string, subject: string): Promise<void> {
    this.log(`[e-mail para ${to}] ${subject}`)
  }
}

/** Produção sem envio configurado: falha com mensagem clara em vez de "enviar" para lugar nenhum. */
export class DisabledMailer implements Mailer {
  async send(): Promise<void> {
    throw new AppError('EMAIL_UNAVAILABLE', 'O envio de e-mail ainda não foi configurado no servidor.')
  }
}
