/**
 * Entrar sem e-mail ("modo demonstração"): só no desenvolvimento local ou na homologação
 * (dev.memorymed.cloud, protegida por senha e só com dados fictícios). Nunca na produção.
 */
export const PRODUCTION_HOSTS = ['t1.memorymed.cloud']

export interface DemoLoginConfig {
  NODE_ENV: 'development' | 'test' | 'production'
  DEV_LOGIN_ENABLED: boolean
  DEMO_LOGIN_ENABLED: boolean
  WEB_ORIGIN: string
}

/** Endereço de produção conhecido? (trava de segurança: o modo demonstração nunca liga nele). */
export function isProductionOrigin(origin: string): boolean {
  let host: string
  try {
    host = new URL(origin).hostname.toLowerCase()
  } catch {
    return false
  }
  return PRODUCTION_HOSTS.includes(host)
}

export function demoLoginAllowed(config: DemoLoginConfig): boolean {
  if (isProductionOrigin(config.WEB_ORIGIN)) {
    return false
  }
  if (config.NODE_ENV === 'development' && config.DEV_LOGIN_ENABLED) {
    return true
  }
  return config.DEMO_LOGIN_ENABLED
}
