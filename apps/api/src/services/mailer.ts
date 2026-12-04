import nodemailer from 'nodemailer'
import { AppError } from '../lib/errors'
import type { Mailer } from '../managers/email-login-manager'

export interface SmtpConfig {
  host: string
  port: number
  user: string
  pass: string
  from: string
}

export class SmtpMailer implements Mailer {
  private readonly transport

  constructor(private readonly config: SmtpConfig) {
    this.transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: { user: config.user, pass: config.pass },
    })
  }

  async send(to: string, subject: string, text: string, html?: string): Promise<void> {
    await this.transport.sendMail({ from: this.config.from, to, subject, text, html }).catch((err: unknown) => {
      throw new AppError('EMAIL_UNAVAILABLE', 'Não foi possível enviar o e-mail agora. Tente de novo em instantes.', undefined, err)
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

/** Produção sem SMTP configurado: falha com mensagem clara em vez de "enviar" para lugar nenhum. */
export class DisabledMailer implements Mailer {
  async send(): Promise<void> {
    throw new AppError('EMAIL_UNAVAILABLE', 'O envio de e-mail ainda não foi configurado no servidor.')
  }
}
