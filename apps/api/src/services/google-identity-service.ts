import { OAuth2Client } from 'google-auth-library'
import { AppError } from '../lib/errors'
import type { GoogleIdentity } from '../managers/auth-manager'

export class GoogleIdentityService {
  private readonly client: OAuth2Client

  constructor(private readonly clientId: string) {
    this.client = new OAuth2Client(clientId)
  }

  async verify(credential: string): Promise<GoogleIdentity> {
    if (!this.clientId) {
      throw new AppError('INVALID_GOOGLE_TOKEN', 'Login Google ainda não configurado (GOOGLE_CLIENT_ID vazio).')
    }
    const ticket = await this.client
      .verifyIdToken({ idToken: credential, audience: this.clientId })
      .catch(() => {
        throw new AppError('INVALID_GOOGLE_TOKEN', 'Não foi possível validar o login Google. Tente de novo.')
      })
    const p = ticket.getPayload()
    if (!p?.email || !p.sub) {
      throw new AppError('INVALID_GOOGLE_TOKEN', 'O Google não retornou e-mail para esta conta.')
    }
    return {
      sub: p.sub,
      email: p.email,
      emailVerified: p.email_verified === true,
      hostedDomain: p.hd ?? null,
      name: p.name ?? p.email,
      picture: p.picture ?? null,
    }
  }
}
