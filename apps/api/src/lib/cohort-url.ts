import { currentPolicy } from './tenant-context'

/**
 * Troca o endereço configurado (WEB_ORIGIN / PUBLIC_API_URL, da turma padrão) pelo da turma em contexto,
 * mantendo o caminho (spec 0027). Ex.: https://plataforma.memorymed.cloud/api → https://turma-21.plataforma.memorymed.cloud/api.
 */
export function forCohort(base: string, siteUrl: string | null = currentPolicy()?.siteUrl ?? null): string {
  if (!siteUrl) return base
  try {
    const target = new URL(siteUrl)
    const url = new URL(base)
    url.protocol = target.protocol
    url.host = target.host
    return url.toString().replace(/\/$/, base.endsWith('/') ? '/' : '')
  } catch {
    return base
  }
}
