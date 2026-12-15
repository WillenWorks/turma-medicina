-- 0022 — Isolamento por turma no banco (spec 0022, fase 2b).
-- A API assume o papel `turma_rls` (sem BYPASSRLS; criado fora das migrações, em deploy/db-init/02-papel-rls.sql) e
-- grava a turma da requisição em `app.cohort_id` a cada conexão. Com isso:
--   * tabelas da turma: só enxerga e só grava linhas da turma do contexto (sem contexto, nada);
--   * tabelas globais: acesso livre (a regra de quem vê o quê continua na API);
--   * cohort_id passa a vir do contexto; sem contexto (seed e scripts como dono do schema) cai na turma 1.
-- Quem tem BYPASSRLS (turma_api antes de assumir o papel) ou é dono das tabelas não é afetado: a API anterior continua
-- funcionando com este banco, então a volta automática do deploy segue segura.

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'access_requests', 'terms', 'class_groups', 'students', 'student_groups', 'professors', 'rooms',
    'disciplines', 'discipline_professors', 'schedule_slots', 'events', 'tasks', 'task_completions', 'class_logs',
    'class_sessions', 'work_groups', 'work_group_members', 'materials', 'comments', 'notifications', 'announcements',
    'change_log', 'review_marks', 'study_groups', 'study_group_members', 'wall_posts', 'wall_reports',
    'wall_member_states'
  ] LOOP
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN cohort_id SET DEFAULT '
      || 'COALESCE(NULLIF(current_setting(''app.cohort_id'', true), '''')::uuid, ''00000000-0000-4000-8000-000000000001''::uuid)',
      t);
    EXECUTE format(
      'CREATE POLICY cohort_isolation ON %I '
      || 'USING (cohort_id = NULLIF(current_setting(''app.cohort_id'', true), '''')::uuid) '
      || 'WITH CHECK (cohort_id = NULLIF(current_setting(''app.cohort_id'', true), '''')::uuid)',
      t);
  END LOOP;

  FOREACH t IN ARRAY ARRAY[
    'organizations', 'cohorts', 'sessions', 'email_login_codes', 'login_failures', 'user_passwords',
    'push_subscriptions', 'terms_acceptances'
  ] LOOP
    EXECUTE format('CREATE POLICY global_access ON %I USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;
