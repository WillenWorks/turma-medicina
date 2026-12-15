import { sql, type SQL } from 'drizzle-orm'
import type { Db } from '../db/client'

/** Colunas que nunca saem no arquivo "meus dados": segredos e ids internos de outra camada. */
const SECRET_KEY = /hash|token|^endpoint$|^p256dh$|^auth$|^cohort_id$/

function clean(row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).filter(([k]) => !SECRET_KEY.test(k)))
}

/** Direitos do titular (spec 0029): exportar e excluir os dados de uma conta. Roda no contexto da turma (RLS). */
export class DefaultAccountRepository {
  constructor(private readonly db: Db) {}

  private async rows(q: SQL): Promise<Record<string, unknown>[]> {
    return (await this.db.execute<Record<string, unknown>>(q)).rows.map(clean)
  }

  async export(userId: string, email: string, studentId: string | null): Promise<Record<string, unknown>> {
    const st = studentId ?? '00000000-0000-0000-0000-000000000000'
    const [conta] = await this.rows(sql`SELECT id, email, name, role, created_at, last_login_at, preferences FROM users WHERE id = ${userId}::uuid`)
    return {
      conta,
      matricula: (await this.rows(sql`SELECT codigo, nome, situacao, linked_at FROM students WHERE id = ${st}::uuid`))[0] ?? null,
      turmas_e_subturmas: await this.rows(sql`
        SELECT g.code, g.name, g.kind, t.label AS periodo FROM student_groups sg
        JOIN class_groups g ON g.id = sg.group_id JOIN terms t ON t.id = g.term_id
        WHERE sg.student_id = ${st}::uuid AND sg.deleted_at IS NULL ORDER BY t.period_number, g.sort_order`),
      aparelhos_conectados: await this.rows(sql`SELECT created_at, expires_at, user_agent FROM sessions WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      notificacoes_no_celular: await this.rows(sql`SELECT device_name, created_at, last_success_at FROM push_subscriptions WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      aceites_do_termo: await this.rows(sql`SELECT version, created_at FROM terms_acceptances WHERE user_id = ${userId}::uuid`),
      pedidos_de_acesso: await this.rows(sql`SELECT * FROM access_requests WHERE user_id = ${userId}::uuid`),
      tarefas_concluidas: await this.rows(sql`
        SELECT t.title, tc.created_at FROM task_completions tc JOIN tasks t ON t.id = tc.task_id WHERE tc.user_id = ${userId}::uuid AND tc.deleted_at IS NULL`),
      revisoes: await this.rows(sql`SELECT * FROM review_marks WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      eventos_e_compromissos_criados: await this.rows(sql`SELECT * FROM events WHERE created_by = ${userId}::uuid AND deleted_at IS NULL`),
      tarefas_criadas: await this.rows(sql`SELECT * FROM tasks WHERE created_by = ${userId}::uuid AND deleted_at IS NULL`),
      diario_de_aula: await this.rows(sql`SELECT * FROM class_logs WHERE created_by = ${userId}::uuid AND deleted_at IS NULL`),
      materiais: await this.rows(sql`SELECT * FROM materials WHERE created_by = ${userId}::uuid AND deleted_at IS NULL`),
      avisos_publicados: await this.rows(sql`SELECT * FROM announcements WHERE created_by = ${userId}::uuid AND deleted_at IS NULL`),
      comentarios: await this.rows(sql`SELECT target_type, target_id, body, created_at, edited_at FROM comments WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      mural_postagens: await this.rows(sql`SELECT space_type, space_id, parent_id, body, created_at, edited_at FROM wall_posts WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      mural_denuncias_feitas: await this.rows(sql`SELECT * FROM wall_reports WHERE reporter_id = ${userId}::uuid`),
      mural_anexos: await this.rows(sql`SELECT post_id, file_name, mime_type, size_bytes, created_at FROM wall_attachments WHERE user_id = ${userId}::uuid AND deleted_at IS NULL`),
      grupos_de_estudo: await this.rows(sql`
        SELECT s.name, m.created_at FROM study_group_members m JOIN study_groups s ON s.id = m.study_group_id
        WHERE m.student_id = ${st}::uuid AND m.deleted_at IS NULL`),
      grupos_de_trabalho: await this.rows(sql`SELECT * FROM work_group_members WHERE student_id = ${st}::uuid AND deleted_at IS NULL`),
      notificacoes_recebidas: await this.rows(sql`
        SELECT title, body, link, created_at, read_at FROM notifications WHERE user_id = ${userId}::uuid ORDER BY created_at DESC LIMIT 500`),
      historico_de_alteracoes_feitas: await this.rows(sql`SELECT entity_type, entity_id, action, changes, created_at FROM change_log WHERE user_id = ${userId}::uuid`),
      dias_de_uso: (await this.rows(sql`SELECT day::text FROM user_activity_days WHERE user_id = ${userId}::uuid ORDER BY day`)).map((r) => r.day),
      tentativas_de_login_com_erro: await this.rows(sql`SELECT created_at FROM login_failures WHERE lower(email) = ${email.toLowerCase()}`),
    }
  }

  async otherAdmins(userId: string): Promise<number> {
    const r = await this.db.execute<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND deleted_at IS NULL AND id <> ${userId}::uuid`)
    return r.rows[0]?.n ?? 0
  }

  /**
   * Exclui a conta: apaga o que é só da pessoa, tira o texto do que ela escreveu para outros (comentários, mural)
   * e anonimiza a conta. O que ela publicou para a turma como liderança (provas, tarefas, materiais) fica, sem nome.
   */
  async delete(userId: string, email: string, studentId: string | null): Promise<void> {
    const st = studentId ?? '00000000-0000-0000-0000-000000000000'
    const mail = email.toLowerCase()
    await this.db.transaction(async (tx) => {
      const run = (q: SQL) => tx.execute(q)
      await run(sql`DELETE FROM sessions WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM push_subscriptions WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM user_passwords WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM terms_acceptances WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM login_failures WHERE lower(email) = ${mail}`)
      await run(sql`DELETE FROM email_login_codes WHERE lower(email) = ${mail}`)
      await run(sql`DELETE FROM task_completions WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM review_marks WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM wall_member_states WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM notifications WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM user_activity_days WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM access_requests WHERE user_id = ${userId}::uuid`)
      await run(sql`DELETE FROM events WHERE created_by = ${userId}::uuid AND visibility = 'pessoal'`)
      await run(sql`DELETE FROM study_group_members WHERE student_id = ${st}::uuid`)
      await run(sql`DELETE FROM work_group_members WHERE student_id = ${st}::uuid`)
      await run(sql`UPDATE comments SET body = '', deleted_at = NOW(), deleted_by = ${userId}::uuid WHERE user_id = ${userId}::uuid`)
      await run(sql`UPDATE wall_posts SET body = '', deleted_at = NOW(), deleted_by = ${userId}::uuid WHERE user_id = ${userId}::uuid`)
      await run(sql`UPDATE students SET linked_user_id = NULL, linked_at = NULL, updated_at = NOW() WHERE linked_user_id = ${userId}::uuid`)
      await run(sql`
        UPDATE users SET email = ${`excluida-${userId}@conta.invalid`}, name = 'Conta excluída', google_sub = NULL, avatar_url = NULL,
          student_id = NULL, calendar_token_hash = NULL, preferences = '{}'::jsonb, updated_at = NOW(), deleted_at = NOW()
        WHERE id = ${userId}::uuid`)
    })
  }
}
