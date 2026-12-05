-- 0008 — no Supabase, o admin do projeto (role postgres) passa a enxergar as tabelas da API
-- (editor de tabelas, importação de alunos pelo painel). Localmente esse role não existe: nada acontece.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') AND current_user <> 'postgres' THEN
    EXECUTE 'GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres';
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT ALL ON TABLES TO postgres', current_user);
  END IF;
END $$;
