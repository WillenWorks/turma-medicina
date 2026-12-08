-- 0016 — backup diário (spec 0014): o papel só-leitura `turma_backup` (criado pelo admin no Supabase) lê todas
-- as tabelas, inclusive as que forem criadas depois. Localmente o papel não existe: nada acontece.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'turma_backup') THEN
    EXECUTE 'GRANT USAGE ON SCHEMA public TO turma_backup';
    EXECUTE 'GRANT SELECT ON ALL TABLES IN SCHEMA public TO turma_backup';
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT ON TABLES TO turma_backup', current_user);
  END IF;
END $$;
