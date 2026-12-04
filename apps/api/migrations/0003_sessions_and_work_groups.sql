-- 0003 — ocorrências de aula (exceções) e grupos de trabalho por aula.

CREATE TABLE class_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  slot_id UUID NOT NULL,
  session_date DATE NOT NULL,              -- data original da ocorrência na grade
  status TEXT NOT NULL DEFAULT 'normal' CHECK (status IN ('normal', 'cancelada')),
  start_time TIME,                         -- NULL = horário da grade
  end_time TIME,
  audience_group_id UUID,                  -- NULL = público da grade; período/turma/subturma = exceção
  room_id UUID,
  notes TEXT,
  max_group_size INTEGER CHECK (max_group_size IS NULL OR max_group_size BETWEEN 2 AND 60),
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CHECK (start_time IS NULL OR end_time IS NULL OR end_time > start_time)
);
CREATE UNIQUE INDEX idx_class_sessions_slot_date_unique ON class_sessions(slot_id, session_date) WHERE deleted_at IS NULL;
CREATE INDEX idx_class_sessions_session_date ON class_sessions(session_date) WHERE deleted_at IS NULL;

CREATE TABLE work_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL,
  name TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_work_groups_session_id ON work_groups(session_id) WHERE deleted_at IS NULL;

CREATE TABLE work_group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  work_group_id UUID NOT NULL,
  session_id UUID NOT NULL,                -- repetido de propósito: sustenta a exclusividade abaixo
  student_id UUID NOT NULL,
  added_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
-- Um aluno em no máximo um grupo por aula — vale mesmo com cliques simultâneos.
CREATE UNIQUE INDEX idx_work_group_members_session_student_unique ON work_group_members(session_id, student_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_work_group_members_group_id ON work_group_members(work_group_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_work_group_members_student_id ON work_group_members(student_id) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_class_sessions_updated_at BEFORE UPDATE ON class_sessions FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_work_groups_updated_at BEFORE UPDATE ON work_groups FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_work_group_members_updated_at BEFORE UPDATE ON work_group_members FOR EACH ROW EXECUTE FUNCTION update_updated_at();
