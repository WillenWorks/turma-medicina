-- 0027 — Uso diário (spec 0030): um registro por conta por dia em que ela usou o site (fuso de São Paulo).
-- Base das métricas do painel da plataforma (uso diário/semanal/mensal, retenção). Só a data: sem páginas, horários ou IP.
CREATE TABLE user_activity_days (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cohort_id UUID NOT NULL DEFAULT COALESCE(NULLIF(current_setting('app.cohort_id', true), '')::uuid, '00000000-0000-4000-8000-000000000001'::uuid),
  user_id UUID NOT NULL,
  day DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_user_activity_days_user_day ON user_activity_days(user_id, day);
CREATE INDEX idx_user_activity_days_cohort_id ON user_activity_days(cohort_id, day) WHERE deleted_at IS NULL;

ALTER TABLE user_activity_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY cohort_isolation ON user_activity_days
  USING (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid)
  WITH CHECK (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid);
