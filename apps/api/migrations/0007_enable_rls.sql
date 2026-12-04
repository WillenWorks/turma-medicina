-- 0007 — camada extra no Supabase: RLS ligado em todas as tabelas, sem políticas.
-- A API (dona das tabelas) continua com acesso total; a API pública do Supabase (anon/authenticated) não lê nada.
DO $$
DECLARE t RECORD;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tableowner = current_user LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
