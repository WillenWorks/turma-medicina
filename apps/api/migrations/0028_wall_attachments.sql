-- 0028 — Anexos no mural dos grupos (spec 0031): arquivos e imagens em postagens e respostas.
-- O anexo nasce "pendente" (post_id NULL) quando o link de envio é gerado e é ligado à postagem ao publicar.
-- Pendentes com mais de 1 dia e anexos de postagens excluídas de vez são apagados (linha e arquivo) pela rotina do mural.
-- Mesmo arquivo no t1 (dev/main) e na plataforma: a parte multi-turma só roda onde existe a tabela cohorts.
CREATE TABLE wall_attachments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  space_type TEXT NOT NULL CHECK (space_type IN ('group', 'study')),
  space_id UUID NOT NULL,
  post_id UUID,
  user_id UUID NOT NULL,
  storage_path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_wall_attachments_path ON wall_attachments(storage_path);
CREATE INDEX idx_wall_attachments_post ON wall_attachments(post_id) WHERE deleted_at IS NULL AND post_id IS NOT NULL;
CREATE INDEX idx_wall_attachments_pending ON wall_attachments(created_at) WHERE post_id IS NULL;
CREATE INDEX idx_wall_attachments_space ON wall_attachments(space_type, space_id);
CREATE TRIGGER trg_wall_attachments_updated_at BEFORE UPDATE ON wall_attachments FOR EACH ROW EXECUTE FUNCTION update_updated_at();
ALTER TABLE wall_attachments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = current_schema() AND tablename = 'cohorts') THEN
    EXECUTE $q$ALTER TABLE wall_attachments ADD COLUMN cohort_id UUID NOT NULL DEFAULT COALESCE(NULLIF(current_setting('app.cohort_id', true), '')::uuid, '00000000-0000-4000-8000-000000000001'::uuid)$q$;
    EXECUTE 'CREATE INDEX idx_wall_attachments_cohort_id ON wall_attachments(cohort_id)';
    EXECUTE $q$CREATE POLICY cohort_isolation ON wall_attachments
      USING (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid)
      WITH CHECK (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid)$q$;
  END IF;
END $$;
