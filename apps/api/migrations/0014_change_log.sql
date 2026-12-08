-- 0014 — histórico de alterações e desfazer (spec 0011).
CREATE TABLE change_log (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('event', 'task', 'material')),
  entity_id UUID NOT NULL,
  user_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created', 'updated', 'deleted', 'restored')),
  -- [{field, before, after}] com valores já legíveis ("qui 10/12 08:00", "Anatomia").
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_change_log_entity ON change_log(entity_type, entity_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_change_log_updated_at BEFORE UPDATE ON change_log FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Arquivo de material apagado só sai do Storage depois do prazo de desfazer; aqui fica quando saiu.
ALTER TABLE materials ADD COLUMN file_purged_at TIMESTAMPTZ;
CREATE INDEX idx_materials_purge ON materials(deleted_at) WHERE deleted_at IS NOT NULL AND kind = 'file' AND file_purged_at IS NULL;

-- Mesma proteção das demais tabelas no Supabase.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE change_log ENABLE ROW LEVEL SECURITY';
END $$;
