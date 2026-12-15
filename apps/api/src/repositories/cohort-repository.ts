import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import { cohorts } from '../db/schema'

export interface CohortRow {
  id: string
  organizationId: string
  name: string
  slug: string
  status: string
  emailDomain: string | null
  settings: Record<string, unknown>
}

const COLUMNS = {
  id: cohorts.id,
  organizationId: cohorts.organizationId,
  name: cohorts.name,
  slug: cohorts.slug,
  status: cohorts.status,
  emailDomain: cohorts.emailDomain,
  settings: cohorts.settings,
}

const LIVE_STATUSES = ['active', 'pilot']

/** Turmas (tabela global). Leitura com cache curto: toda requisição resolve a turma pelo endereço. */
export class DefaultCohortRepository {
  private cache = new Map<string, { row: CohortRow | null; at: number }>()

  constructor(
    private readonly db: Db,
    private readonly ttlMs = 60_000,
  ) {}

  async bySlug(slug: string): Promise<CohortRow | null> {
    const hit = this.cache.get(slug)
    if (hit && Date.now() - hit.at < this.ttlMs) {
      return hit.row
    }
    const [r] = await this.db
      .select(COLUMNS)
      .from(cohorts)
      .where(and(eq(cohorts.slug, slug), isNull(cohorts.deletedAt)))
    const row = r ?? null
    this.cache.set(slug, { row, at: Date.now() })
    return row
  }

  /** Junta `patch` às configurações da turma; chave com valor null sai (marca da turma, spec 0026). */
  async patchSettings(id: string, patch: Record<string, unknown>): Promise<void> {
    const remove = Object.keys(patch).filter((k) => patch[k] === null)
    const set = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== null))
    await this.db
      .update(cohorts)
      .set({ settings: sql`(${cohorts.settings} || ${JSON.stringify(set)}::jsonb) - ARRAY(SELECT jsonb_array_elements_text(${JSON.stringify(remove)}::jsonb))`, updatedAt: new Date() })
      .where(eq(cohorts.id, id))
    this.cache.clear()
  }

  /** Esquece o cache (depois de mudar a configuração de uma turma). */
  forget(slug?: string): void {
    if (slug) this.cache.delete(slug)
    else this.cache.clear()
  }

  /** Turmas em uso (ativas ou em piloto): as rotinas em segundo plano rodam uma vez para cada. */
  async listLive(): Promise<CohortRow[]> {
    return this.db
      .select(COLUMNS)
      .from(cohorts)
      .where(and(inArray(cohorts.status, LIVE_STATUSES), isNull(cohorts.deletedAt)))
      .orderBy(cohorts.createdAt)
  }
}

export function isLiveCohort(c: CohortRow): boolean {
  return LIVE_STATUSES.includes(c.status)
}
