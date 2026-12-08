-- 0019 — Mural dos grupos (spec 0018).
-- Espaços: turma/subturma/divisão (class_groups) e grupos de estudo (study_groups).
-- LGPD: postagens apagadas/removidas e grupos encerrados são EXCLUÍDOS DE VEZ por rotina (30 dias / 6 meses) —
-- exceção documentada à regra de soft delete.

-- Divisão montada pela liderança (ex.: inglês por nível), opcionalmente ligada a uma disciplina.
ALTER TABLE class_groups DROP CONSTRAINT IF EXISTS class_groups_kind_check;
ALTER TABLE class_groups ADD CONSTRAINT class_groups_kind_check CHECK (kind IN ('periodo', 'turma', 'subturma', 'divisao'));
ALTER TABLE class_groups ADD COLUMN discipline_id UUID;

CREATE TABLE study_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  discipline_id UUID,
  starts_on DATE NOT NULL,
  ends_on DATE,
  closed_at TIMESTAMPTZ,
  idle_warned_at TIMESTAMPTZ,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE TRIGGER trg_study_groups_updated_at BEFORE UPDATE ON study_groups FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE study_group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  study_group_id UUID NOT NULL,
  student_id UUID NOT NULL,
  added_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_study_group_members_unique ON study_group_members(study_group_id, student_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_study_group_members_student ON study_group_members(student_id) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_study_group_members_updated_at BEFORE UPDATE ON study_group_members FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE wall_posts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  space_type TEXT NOT NULL CHECK (space_type IN ('group', 'study')),
  space_id UUID NOT NULL,
  parent_id UUID,
  user_id UUID NOT NULL,
  body TEXT NOT NULL,
  pinned_at TIMESTAMPTZ,
  edited_at TIMESTAMPTZ,
  hidden_at TIMESTAMPTZ,
  deleted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_wall_posts_space ON wall_posts(space_type, space_id, created_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_wall_posts_parent ON wall_posts(parent_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_wall_posts_deleted ON wall_posts(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE TRIGGER trg_wall_posts_updated_at BEFORE UPDATE ON wall_posts FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE wall_reports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  post_id UUID NOT NULL,
  reporter_id UUID NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('paciente', 'ofensa', 'outro')),
  note TEXT,
  resolved_at TIMESTAMPTZ,
  resolved_by UUID,
  resolution TEXT CHECK (resolution IN ('restaurado', 'removido')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_wall_reports_unique ON wall_reports(post_id, reporter_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_wall_reports_open ON wall_reports(created_at) WHERE deleted_at IS NULL AND resolved_at IS NULL;
CREATE TRIGGER trg_wall_reports_updated_at BEFORE UPDATE ON wall_reports FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Silenciar um mural e "lido até" (contador de novidades): uma linha por pessoa e espaço.
CREATE TABLE wall_member_states (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  space_type TEXT NOT NULL CHECK (space_type IN ('group', 'study')),
  space_id UUID NOT NULL,
  muted BOOLEAN NOT NULL DEFAULT false,
  last_read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_wall_member_states_unique ON wall_member_states(user_id, space_type, space_id) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_wall_member_states_updated_at BEFORE UPDATE ON wall_member_states FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE terms_acceptances (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  version TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_terms_acceptances_unique ON terms_acceptances(user_id, version) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_terms_acceptances_updated_at BEFORE UPDATE ON terms_acceptances FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DO $$ BEGIN EXECUTE 'ALTER TABLE study_groups ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE study_group_members ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE wall_posts ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE wall_reports ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE wall_member_states ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE terms_acceptances ENABLE ROW LEVEL SECURITY'; END $$;
