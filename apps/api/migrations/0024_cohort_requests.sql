-- 0024 — Pedidos de turma nova (spec 0023, cadastro self-service da plataforma). Tabela global: o pedido ainda não
-- tem turma. Só a API acessa (RLS ligado, política global_access como as demais globais da 0022).
CREATE TABLE cohort_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  institution TEXT NOT NULL,
  course TEXT NOT NULL,
  cohort_name TEXT NOT NULL,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  term_label TEXT NOT NULL,
  term_starts_on DATE NOT NULL,
  groups JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- unverified: e-mail ainda não confirmado; pending: na fila; approved/rejected: decidido pelo dono da plataforma.
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (status IN ('unverified', 'pending', 'approved', 'rejected')),
  code_hash TEXT,
  code_expires_at TIMESTAMPTZ,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  verified_at TIMESTAMPTZ,
  decided_by TEXT,
  decided_at TIMESTAMPTZ,
  reject_reason TEXT,
  cohort_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_cohort_requests_pending_slug ON cohort_requests(slug) WHERE deleted_at IS NULL AND status = 'pending';
CREATE UNIQUE INDEX idx_cohort_requests_pending_email ON cohort_requests(email) WHERE deleted_at IS NULL AND status = 'pending';
CREATE INDEX idx_cohort_requests_status ON cohort_requests(status, created_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_cohort_requests_email_created ON cohort_requests(email, created_at) WHERE deleted_at IS NULL;

ALTER TABLE cohort_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY global_access ON cohort_requests USING (true) WITH CHECK (true);
