import type { Role } from '@turma/shared'
import { z } from 'zod'
import { initials, logoVersion } from './branding-rules'

/**
 * Configuração por turma (spec 0022, fase 2d). Vem de `cohorts.email_domain` e `cohorts.settings`; para a turma padrão
 * (t1), o que faltar vem do `.env` (ALLOWED_EMAIL_DOMAIN, ADMIN_EMAILS…), como antes do multi-tenant.
 */
export interface CohortPolicy {
  /** Domínio do e-mail institucional aceito no login; null = turma sem domínio definido (ninguém entra). */
  emailDomain: string | null
  /** E-mail (minúsculo) → papel dado ao entrar. */
  roleGrants: Map<string, Role>
  displayName: string
  tagline: string
  /** Marca (spec 0026): cor principal (#rrggbb) ou null = verde padrão. */
  color: string | null
  /** Versão do logo enviado (null = sem logo). */
  logoVersion: string | null
  /** Brasão: logo enviado, o brasão padrão (só a turma padrão) ou as iniciais. */
  crest: 'logo' | 'default' | 'initials'
  /** Turma padrão do endereço (no t1, a única): textos originais da Medicina Unifacvest. */
  isDefault: boolean
  initials: string
  /** Endereço da turma (https://<slug>.<TENANT_BASE_DOMAIN>); null na turma padrão = usar WEB_ORIGIN. */
  siteUrl: string | null
}

const emailList = z.array(z.string().trim().toLowerCase().email()).max(50).default([])

export const cohortSettingsSchema = z.object({
  display_name: z.string().trim().min(2).max(60).optional(),
  tagline: z.string().trim().max(120).optional(),
  admin_emails: emailList,
  lider_emails: emailList,
  vice_lider_emails: emailList,
  brand_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  // data:image/...;base64 — conferido de novo (tipo e assinatura) ao salvar e ao servir.
  logo: z.string().startsWith('data:image/').max(300_000).optional(),
})

export type CohortSettings = z.infer<typeof cohortSettingsSchema>

export interface PolicyEnv {
  ALLOWED_EMAIL_DOMAIN: string
  ADMIN_EMAILS: string[]
  LIDER_EMAILS: string[]
  VICE_LIDER_EMAILS: string[]
  DEFAULT_COHORT_SLUG: string
  TENANT_BASE_DOMAIN?: string
}

export const DEFAULT_TAGLINE = 'Agenda, turmas e materiais da turma.'

/** Configuração gravada inválida não derruba a turma: campos ruins são ignorados. */
export function parseSettings(raw: unknown): CohortSettings {
  const parsed = cohortSettingsSchema.safeParse(raw ?? {})
  if (parsed.success) return parsed.data
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const safe: Record<string, unknown> = {}
  for (const key of Object.keys(cohortSettingsSchema.shape)) {
    const one = cohortSettingsSchema.pick({ [key]: true } as { display_name: true }).safeParse({ [key]: obj[key] })
    if (one.success) Object.assign(safe, one.data)
  }
  return cohortSettingsSchema.parse(safe)
}

const GRANT_PRIORITY: Exclude<Role, 'aluno'>[] = ['admin', 'lider', 'vice_lider']

export function buildRoleGrants(lists: Record<Exclude<Role, 'aluno'>, string[]>): Map<string, Role> {
  const grants = new Map<string, Role>()
  // Ordem inversa: se um e-mail aparece em duas listas, vence o papel mais alto.
  for (const role of [...GRANT_PRIORITY].reverse()) {
    for (const email of lists[role]) {
      const key = email.trim().toLowerCase()
      if (key) grants.set(key, role)
    }
  }
  return grants
}

export function resolveCohortPolicy(
  cohort: { slug: string; name: string; emailDomain: string | null; settings: unknown },
  env: PolicyEnv,
): CohortPolicy {
  const isDefault = cohort.slug === env.DEFAULT_COHORT_SLUG
  const s = parseSettings(cohort.settings)
  const fromEnv = (list: string[]) => (isDefault ? list : [])
  const domain = (cohort.emailDomain ?? (isDefault ? env.ALLOWED_EMAIL_DOMAIN : '')).trim().toLowerCase()
  return {
    emailDomain: domain || null,
    roleGrants: buildRoleGrants({
      admin: [...fromEnv(env.ADMIN_EMAILS), ...s.admin_emails],
      lider: [...fromEnv(env.LIDER_EMAILS), ...s.lider_emails],
      vice_lider: [...fromEnv(env.VICE_LIDER_EMAILS), ...s.vice_lider_emails],
    }),
    displayName: s.display_name ?? cohort.name,
    tagline: s.tagline ?? DEFAULT_TAGLINE,
    color: s.brand_color ?? null,
    logoVersion: s.logo ? logoVersion(s.logo) : null,
    crest: s.logo ? 'logo' : isDefault ? 'default' : 'initials',
    initials: initials(s.display_name ?? cohort.name),
    isDefault,
    siteUrl: !isDefault && env.TENANT_BASE_DOMAIN ? `https://${cohort.slug}.${env.TENANT_BASE_DOMAIN}` : null,
  }
}

/** Nome da turma nos e-mails e na agenda (.ics). A turma padrão (t1) mantém o nome original. */
export function mailLabel(policy: CohortPolicy | null): string {
  return policy && !policy.isDefault ? policy.displayName : 'Medicina 2026–2032'
}
