-- 0025 — Convite por link (spec 0025): turma sem e-mail institucional (ou com gente de fora do domínio) entra por um
-- link criado pela liderança. O convite só libera o domínio do e-mail; a matrícula continua sendo conferida (ou vira
-- pedido de acesso que a liderança aprova).
CREATE TABLE cohort_invites (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cohort_id UUID NOT NULL DEFAULT COALESCE(NULLIF(current_setting('app.cohort_id', true), '')::uuid, '00000000-0000-4000-8000-000000000001'::uuid),
  token_hash TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_by UUID,
  expires_at TIMESTAMPTZ NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 200 CHECK (max_uses BETWEEN 1 AND 1000),
  uses INTEGER NOT NULL DEFAULT 0,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_cohort_invites_cohort_id ON cohort_invites(cohort_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_cohort_invites_token ON cohort_invites(token_hash) WHERE deleted_at IS NULL;

ALTER TABLE cohort_invites ENABLE ROW LEVEL SECURITY;
CREATE POLICY cohort_isolation ON cohort_invites
  USING (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid)
  WITH CHECK (cohort_id = NULLIF(current_setting('app.cohort_id', true), '')::uuid);

-- Quem pediu a turma pelo cadastro (spec 0023) passa a ser admin dela: é quem aprova pedidos de acesso.
UPDATE cohorts
SET settings = settings || jsonb_build_object('admin_emails', settings->'lider_emails'), updated_at = NOW()
WHERE status = 'pilot' AND settings ? 'lider_emails' AND NOT settings ? 'admin_emails';
