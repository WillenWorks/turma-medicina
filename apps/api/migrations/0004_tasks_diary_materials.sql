-- 0004 — tarefas e diário presos a uma aula (ocorrência) e materiais por link.

ALTER TABLE tasks ADD COLUMN slot_id UUID;
ALTER TABLE tasks ADD COLUMN session_date DATE;
CREATE INDEX idx_tasks_occurrence ON tasks(slot_id, session_date) WHERE deleted_at IS NULL AND slot_id IS NOT NULL;
CREATE INDEX idx_tasks_discipline_id ON tasks(discipline_id) WHERE deleted_at IS NULL;

ALTER TABLE class_logs ADD COLUMN slot_id UUID;
ALTER TABLE class_logs ADD COLUMN updated_by UUID;
CREATE UNIQUE INDEX idx_class_logs_occurrence_unique ON class_logs(slot_id, class_date) WHERE deleted_at IS NULL AND slot_id IS NOT NULL;

CREATE TABLE materials (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('drive_file', 'drive_folder', 'link')),
  drive_file_id TEXT,
  discipline_id UUID,
  slot_id UUID,
  session_date DATE,
  task_id UUID,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_materials_discipline_id ON materials(discipline_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_materials_occurrence ON materials(slot_id, session_date) WHERE deleted_at IS NULL AND slot_id IS NOT NULL;
CREATE INDEX idx_materials_task_id ON materials(task_id) WHERE deleted_at IS NULL AND task_id IS NOT NULL;
CREATE TRIGGER trg_materials_updated_at BEFORE UPDATE ON materials FOR EACH ROW EXECUTE FUNCTION update_updated_at();
