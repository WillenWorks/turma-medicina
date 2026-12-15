import { sql } from 'drizzle-orm'
import type { Db } from '../db/client'
import type { EngagementType, RawCohortData } from '../lib/platform-metrics'

const TZ = 'America/Sao_Paulo'

/** Dado bruto do painel da plataforma (spec 0030). `rawForCohort` roda no contexto da turma (RLS). */
export class DefaultPlatformStatsRepository {
  constructor(private readonly db: Db) {}

  async rawForCohort(since: string, today: string): Promise<RawCohortData> {
    const one = async (q: ReturnType<typeof sql>) => Number((await this.db.execute<{ n: number }>(q)).rows[0]?.n ?? 0)
    const students = await one(sql`SELECT count(*)::int AS n FROM students WHERE situacao = 'CURSANDO' AND deleted_at IS NULL`)
    const linked = await one(sql`SELECT count(*)::int AS n FROM students WHERE situacao = 'CURSANDO' AND deleted_at IS NULL AND linked_user_id IS NOT NULL`)
    const pendingAccess = await one(sql`SELECT count(*)::int AS n FROM access_requests WHERE status = 'pending' AND deleted_at IS NULL`)
    // Só contas de alunos (com matrícula): admin e liderança sem matrícula não entram na taxa.
    const activity = (
      await this.db.execute<{ user_id: string; day: string }>(sql`
        SELECT a.user_id, a.day::text AS day FROM user_activity_days a
        JOIN users u ON u.id = a.user_id AND u.student_id IS NOT NULL AND u.deleted_at IS NULL
        WHERE a.day >= ${since}::date AND a.deleted_at IS NULL`)
    ).rows.map((r) => ({ userId: r.user_id, day: r.day }))
    const local = (col: ReturnType<typeof sql>) => sql`((${col}) AT TIME ZONE ${TZ})::date`
    const engagement = (
      await this.db.execute<{ user_id: string; day: string; type: EngagementType }>(sql`
        WITH alunos AS (SELECT id FROM users WHERE student_id IS NOT NULL AND deleted_at IS NULL),
        acoes AS (
          SELECT s.user_id, ${local(sql`s.created_at`)} AS day, 'login' AS type FROM sessions s JOIN alunos a ON a.id = s.user_id
          UNION ALL SELECT user_id, ${local(sql`completed_at`)}, 'tarefa' FROM task_completions WHERE deleted_at IS NULL
          UNION ALL SELECT user_id, ${local(sql`created_at`)}, 'revisao' FROM review_marks WHERE deleted_at IS NULL
          UNION ALL SELECT created_by, ${local(sql`created_at`)}, 'agenda' FROM events WHERE visibility = 'pessoal' AND deleted_at IS NULL
          UNION ALL SELECT user_id, ${local(sql`created_at`)}, 'comentario' FROM comments WHERE deleted_at IS NULL
          UNION ALL SELECT user_id, ${local(sql`created_at`)}, 'mural' FROM wall_posts WHERE deleted_at IS NULL
        )
        SELECT x.user_id, x.day::text AS day, x.type FROM acoes x JOIN alunos a ON a.id = x.user_id
        WHERE x.day BETWEEN ${since}::date AND ${today}::date`)
    ).rows.map((r) => ({ userId: r.user_id, day: r.day, type: r.type }))
    const published = (
      await this.db.execute<{ type: string; n: number }>(sql`
        SELECT 'provas_eventos' AS type, count(*)::int AS n FROM events WHERE visibility = 'turma' AND deleted_at IS NULL AND created_at >= NOW() - INTERVAL '28 days'
        UNION ALL SELECT 'tarefas', count(*)::int FROM tasks WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '28 days'
        UNION ALL SELECT 'materiais', count(*)::int FROM materials WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '28 days'
        UNION ALL SELECT 'avisos', count(*)::int FROM announcements WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '28 days'
        UNION ALL SELECT 'diario', count(*)::int FROM class_logs WHERE deleted_at IS NULL AND created_at >= NOW() - INTERVAL '28 days'`)
    ).rows
    return { students, linked, pendingAccess, activity, engagement, published: Object.fromEntries(published.map((p) => [p.type, Number(p.n)])) }
  }

  /** Dados das turmas (tabela global). */
  async cohortsInfo(): Promise<Map<string, { createdAt: string; organization: string | null }>> {
    const rows = (
      await this.db.execute<{ id: string; created_at: string; org: string | null }>(sql`
        SELECT c.id, c.created_at::text, o.name AS org FROM cohorts c LEFT JOIN organizations o ON o.id = c.organization_id WHERE c.deleted_at IS NULL`)
    ).rows
    return new Map(rows.map((r) => [r.id, { createdAt: r.created_at, organization: r.org }]))
  }

  async pendingCohortRequests(): Promise<number> {
    const r = await this.db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM cohort_requests WHERE status = 'pending' AND deleted_at IS NULL`)
    return Number(r.rows[0]?.n ?? 0)
  }
}
