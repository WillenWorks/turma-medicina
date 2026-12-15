/**
 * Multi-tenant (spec 0022): cada turma (cohort) pertence a uma organização e todo dado da turma tem cohort_id.
 * Regras puras; a migração 0021 é a fonte da verdade do banco.
 */

/** Turma 1 (t1.memorymed.cloud): dona de todos os dados anteriores à migração 0021. */
export const TURMA_1_ID = '00000000-0000-4000-8000-000000000001'
export const TURMA_1_SLUG = 't1'

/** Tabelas com cohort_id (dado da turma). Toda tabela nova entra aqui ou em GLOBAL_TABLES — o teste de schema confere. */
export const TENANT_TABLES = [
  'users', 'access_requests', 'terms', 'class_groups', 'students', 'student_groups', 'professors', 'rooms',
  'disciplines', 'discipline_professors', 'schedule_slots', 'events', 'tasks', 'task_completions', 'class_logs',
  'class_sessions', 'work_groups', 'work_group_members', 'materials', 'comments', 'notifications', 'announcements',
  'change_log', 'review_marks', 'study_groups', 'study_group_members', 'wall_posts', 'wall_reports',
  'wall_member_states', 'cohort_invites', 'admin_audit', 'user_activity_days', 'wall_attachments',
] as const

/** Sem cohort_id: a própria estrutura de turmas e o que é da pessoa/conta (sessão, senha, aparelhos, aceite do termo). */
export const GLOBAL_TABLES = [
  'organizations', 'cohorts', 'cohort_requests', 'sessions', 'email_login_codes', 'login_failures', 'user_passwords',
  'push_subscriptions', 'terms_acceptances', 'schema_migrations',
] as const

/** Subdomínios que nunca viram turma (infra, marca, ambientes). */
export const RESERVED_SLUGS = new Set([
  'www', 'api', 'app', 'admin', 'dev', 'hml', 'staging', 'test', 'teste', 'demo', 'mail', 'email', 'smtp', 'ftp',
  'static', 'cdn', 'assets', 'status', 'blog', 'ajuda', 'help', 'suporte', 'support', 'login', 'cadastro', 'signup',
  'memorymed', 'plataforma',
])

const SLUG_RE = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/

export type SlugProblem = 'formato' | 'reservado'

/** Slug de turma/organização: 1–40 caracteres, minúsculas, números e hífen (não no começo/fim), sem "--". */
export function validateSlug(slug: string): SlugProblem | null {
  if (!SLUG_RE.test(slug) || slug.includes('--')) {
    return 'formato'
  }
  return RESERVED_SLUGS.has(slug) ? 'reservado' : null
}

/** Sugere um slug a partir do nome ("Medicina 2026/2 — Turma A" → "medicina-2026-2-turma-a"). */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '')
}

/**
 * Qual turma o endereço pede: "<slug>.<domínio base>" → slug. Fora do domínio base (localhost, IP, domínio antigo)
 * ou num subdomínio reservado (ex.: dev), devolve null e quem chama usa a turma padrão do ambiente.
 */
export function cohortSlugFromHost(host: string | undefined, baseDomain: string): string | null {
  if (!host) {
    return null
  }
  const h = host.toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '')
  const base = baseDomain.toLowerCase().replace(/^\./, '')
  if (!h.endsWith(`.${base}`)) {
    return null
  }
  const sub = h.slice(0, -(base.length + 1))
  if (sub.includes('.')) {
    return null
  }
  return validateSlug(sub) === null ? sub : null
}

/** Turma da requisição: o subdomínio, se for de turma; senão a turma padrão do ambiente (dev, localhost, IP). */
export function pickCohortSlug(host: string | undefined, baseDomain: string, defaultSlug: string): string {
  return cohortSlugFromHost(host, baseDomain) ?? defaultSlug
}

export type RlsDecision = { role: string } | { role: null; problem: string | null }

/**
 * Isolamento no banco: com DB_RLS_ROLE a API assume o papel com RLS (precisa existir e a conta ser membro dele).
 * Em produção é obrigatório — só desliga com DB_RLS_ROLE=off, de propósito.
 */
export function rlsDecision(config: { NODE_ENV: string; DB_RLS_ROLE: string }): RlsDecision {
  const role = config.DB_RLS_ROLE.trim()
  if (role === 'off') {
    return { role: null, problem: null }
  }
  if (role) {
    return { role }
  }
  return config.NODE_ENV === 'production'
    ? { role: null, problem: 'DB_RLS_ROLE vazio em produção (use turma_rls, ou off de propósito)' }
    : { role: null, problem: null }
}
