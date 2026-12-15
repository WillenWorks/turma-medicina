-- 0026 — Registro das ações de administração (spec 0029, LGPD): quem fez o quê, quando e em quê.
-- Guarda só a ação, o alvo (id) e um resumo; nunca o conteúdo enviado (listas de alunos, imagens).
CREATE TABLE admin_audit (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cohort_id UUID NOT NULL DEFAULT COALESCE(NULLIF(current_setting('app.cohort_id', true), '')::uuid, '00000000-0000-4000-8000-000000000001'::uuid),
  actor_id UUID NOT NULL,
  action TEXT NOT NULL,
  target_id UUID,
  status INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_admin_audit_cohort_created ON admin_audit(cohort_id, created_at DESC) WHERE deleted_at IS NULL;

ALTER TABLE admin_audit ENABLE ROW LEVEL SECURITY;
CREATE POLICY cohort_isolation ON admin_audit
  USING (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid)
  WITH CHECK (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid);
