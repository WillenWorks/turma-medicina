-- 0017 — Revisão espaçada (spec 0016): o que cada pessoa já marcou como revisado.
-- Uma linha por pessoa + disciplina + data da aula + etapa (1d, 7d, 30d). Desmarcar = soft delete.

CREATE TABLE review_marks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  discipline_id UUID NOT NULL,
  class_date DATE NOT NULL,
  step TEXT NOT NULL CHECK (step IN ('1d', '7d', '30d')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_review_marks_unique ON review_marks(user_id, discipline_id, class_date, step) WHERE deleted_at IS NULL;
CREATE INDEX idx_review_marks_user_date ON review_marks(user_id, class_date) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_review_marks_updated_at BEFORE UPDATE ON review_marks FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DO $$ BEGIN EXECUTE 'ALTER TABLE review_marks ENABLE ROW LEVEL SECURITY'; END $$;
