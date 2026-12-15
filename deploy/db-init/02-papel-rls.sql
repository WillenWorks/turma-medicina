-- Papel com RLS da API (spec 0022, fase 2b). Idempotente: roda na criação do volume e a cada deploy (como postgres),
-- depois das migrações. A API entra como turma_api e assume turma_rls em cada conexão (DB_RLS_ROLE): sem BYPASSRLS,
-- as políticas da migração 0022 isolam cada turma.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'turma_rls') THEN
    CREATE ROLE turma_rls NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;
GRANT turma_rls TO turma_api;
GRANT USAGE ON SCHEMA public TO turma_rls;
GRANT USAGE ON SCHEMA extensions TO turma_rls;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO turma_rls;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO turma_rls;
ALTER DEFAULT PRIVILEGES FOR ROLE turma_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO turma_rls;
ALTER DEFAULT PRIVILEGES FOR ROLE turma_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO turma_rls;
