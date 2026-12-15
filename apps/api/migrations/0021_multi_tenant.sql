-- 0021 — Base multi-tenant (spec 0022): organizações (instituição, atlética, centro acadêmico...) e turmas (cohorts).
-- Todo dado da turma ganha cohort_id. Os dados que já existem são da "turma 1" (o t1.memorymed.cloud), com UUID fixo.
-- Só acrescenta: nenhuma linha muda de valor, nenhuma tabela é reescrita (ADD COLUMN com DEFAULT constante é instantâneo
-- no Postgres 11+). O DEFAULT é provisório: sai quando todas as escritas da API passarem cohort_id (fase 2b da spec).

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  kind TEXT NOT NULL DEFAULT 'turma' CHECK (kind IN ('turma', 'entidade', 'instituicao')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pilot', 'suspended', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_organizations_slug_unique ON organizations(slug) WHERE deleted_at IS NULL;

CREATE TABLE cohorts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id UUID NOT NULL,
  name TEXT NOT NULL,
  -- Subdomínio: <slug>.memorymed.cloud (t1 = turma 1).
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$'),
  course TEXT NOT NULL DEFAULT 'medicina',
  -- Domínio do e-mail institucional aceito no login (NULL = qualquer e-mail verificado; decisão por turma).
  email_domain TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pilot', 'suspended', 'archived')),
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_cohorts_slug_unique ON cohorts(slug) WHERE deleted_at IS NULL;
CREATE INDEX idx_cohorts_organization_id ON cohorts(organization_id) WHERE deleted_at IS NULL;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE cohorts ENABLE ROW LEVEL SECURITY;

-- Turma 1: os dados que já existem (produção t1 e qualquer banco anterior a esta migração).
INSERT INTO organizations (id, name, slug, kind)
VALUES ('00000000-0000-4000-8000-000000000001', 'Turma 1', 't1', 'turma');
INSERT INTO cohorts (id, organization_id, name, slug, email_domain)
VALUES ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'Turma 1', 't1', 'unifacvest.edu.br');

-- cohort_id em todo dado da turma (lista espelhada em src/lib/tenant-rules.ts → TENANT_TABLES).
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'access_requests', 'terms', 'class_groups', 'students', 'student_groups', 'professors', 'rooms',
    'disciplines', 'discipline_professors', 'schedule_slots', 'events', 'tasks', 'task_completions', 'class_logs',
    'class_sessions', 'work_groups', 'work_group_members', 'materials', 'comments', 'notifications', 'announcements',
    'change_log', 'review_marks', 'study_groups', 'study_group_members', 'wall_posts', 'wall_reports',
    'wall_member_states'
  ] LOOP
    EXECUTE format(
      'ALTER TABLE %I ADD COLUMN cohort_id UUID NOT NULL DEFAULT %L::uuid',
      t, '00000000-0000-4000-8000-000000000001');
    EXECUTE format('CREATE INDEX %I ON %I(cohort_id) WHERE deleted_at IS NULL', 'idx_' || t || '_cohort_id', t);
  END LOOP;
END $$;

-- Únicos que eram da turma inteira passam a valer por turma.
DROP INDEX idx_terms_label_unique;
CREATE UNIQUE INDEX idx_terms_cohort_label_unique ON terms(cohort_id, label) WHERE deleted_at IS NULL;
DROP INDEX idx_students_codigo_unique;
CREATE UNIQUE INDEX idx_students_cohort_codigo_unique ON students(cohort_id, codigo) WHERE deleted_at IS NULL;
DROP INDEX idx_professors_name_unique;
CREATE UNIQUE INDEX idx_professors_cohort_name_unique ON professors(cohort_id, name) WHERE deleted_at IS NULL;
