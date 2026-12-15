import { APP_TIMEZONE, localDateInZone } from '@turma/shared'
import { parseSettings, type PolicyEnv } from '../lib/cohort-policy'
import { computeMetrics, mergeRaw, windowStart, type CohortMetrics, type RawCohortData } from '../lib/platform-metrics'
import { runWithCohort } from '../lib/tenant-context'
import type { DefaultCohortRepository } from '../repositories/cohort-repository'
import type { DefaultPlatformStatsRepository } from '../repositories/platform-stats-repository'

export interface CohortSummary {
  id: string
  slug: string
  name: string
  organization: string | null
  status: string
  isDefault: boolean
  createdAt: string | null
  metrics: CohortMetrics
}

/** Painel da plataforma (spec 0030): métricas de cada turma, lidas uma a uma no contexto de cada uma (RLS). */
export class PlatformStatsManager {
  constructor(
    private readonly cohorts: Pick<DefaultCohortRepository, 'listLive'>,
    private readonly repo: DefaultPlatformStatsRepository,
    private readonly env: Pick<PolicyEnv, 'DEFAULT_COHORT_SLUG'>,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async dashboard() {
    const today = localDateInZone(this.now(), APP_TIMEZONE)
    const since = windowStart(today)
    const [list, info, pendingCohortRequests] = await Promise.all([this.cohorts.listLive(), this.repo.cohortsInfo(), this.repo.pendingCohortRequests()])
    const raws: RawCohortData[] = []
    const cohorts: CohortSummary[] = []
    for (const cohort of list) {
      const raw = await runWithCohort(cohort.id, () => this.repo.rawForCohort(since, today))
      raws.push(raw)
      const s = parseSettings(cohort.settings)
      cohorts.push({
        id: cohort.id,
        slug: cohort.slug,
        name: s.display_name ?? cohort.name,
        organization: info.get(cohort.id)?.organization ?? null,
        status: cohort.status,
        isDefault: cohort.slug === this.env.DEFAULT_COHORT_SLUG,
        createdAt: info.get(cohort.id)?.createdAt ?? null,
        metrics: computeMetrics(raw, today),
      })
    }
    return { generatedAt: this.now().toISOString(), today, pendingCohortRequests, platform: computeMetrics(mergeRaw(raws), today), cohorts }
  }
}
