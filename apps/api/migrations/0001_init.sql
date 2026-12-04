-- 0001 — estrutura inicial
-- Convenções: TEXT, TIMESTAMPTZ (UTC), uuid_generate_v4(), soft delete, sem FK (integridade na aplicação).

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Período letivo ------------------------------------------------------------
CREATE TABLE terms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  label TEXT NOT NULL,                 -- '2026/2'
  period_number INTEGER NOT NULL,      -- 1..12
  starts_on DATE NOT NULL,
  ends_on DATE,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_terms_label_unique ON terms(label) WHERE deleted_at IS NULL;

-- Turmas e subturmas (hierarquia: periodo → turma → subturma) ----------------
CREATE TABLE class_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  term_id UUID NOT NULL,
  parent_id UUID,
  code TEXT NOT NULL,                  -- 'P1', 'A', 'A1'
  external_code TEXT,                  -- código do Unimestre, ex. '10001A1'
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('periodo', 'turma', 'subturma')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_class_groups_term_code_unique ON class_groups(term_id, code) WHERE deleted_at IS NULL;
CREATE INDEX idx_class_groups_parent_id ON class_groups(parent_id) WHERE deleted_at IS NULL;

-- Relatório de alunos (importado) -------------------------------------------
CREATE TABLE students (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  codigo TEXT NOT NULL,
  nome TEXT NOT NULL,
  nome_normalizado TEXT NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'CURSANDO',
  linked_user_id UUID,
  linked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_students_codigo_unique ON students(codigo) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_students_linked_user_id_unique ON students(linked_user_id) WHERE deleted_at IS NULL AND linked_user_id IS NOT NULL;

CREATE TABLE student_groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL,
  group_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_student_groups_unique ON student_groups(student_id, group_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_student_groups_group_id ON student_groups(group_id) WHERE deleted_at IS NULL;

-- Contas e sessões ----------------------------------------------------------
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  google_sub TEXT,
  name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'aluno' CHECK (role IN ('admin', 'lider', 'vice_lider', 'aluno')),
  student_id UUID,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_users_email_unique ON users(LOWER(email)) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_users_google_sub_unique ON users(google_sub) WHERE deleted_at IS NULL AND google_sub IS NOT NULL;

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_sessions_token_hash_unique ON sessions(token_hash) WHERE deleted_at IS NULL;
CREATE INDEX idx_sessions_user_id ON sessions(user_id) WHERE deleted_at IS NULL;

CREATE TABLE access_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  informed_codigo TEXT,
  reason TEXT NOT NULL,                -- 'name_mismatch' | 'already_linked'
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_access_requests_pending ON access_requests(user_id) WHERE deleted_at IS NULL AND status = 'pending';

-- Estrutura acadêmica -------------------------------------------------------
CREATE TABLE professors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_professors_name_unique ON professors(name) WHERE deleted_at IS NULL;

CREATE TABLE rooms (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  building TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);

CREATE TABLE disciplines (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  term_id UUID NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  color TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_disciplines_term_code_unique ON disciplines(term_id, code) WHERE deleted_at IS NULL;

CREATE TABLE discipline_professors (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  discipline_id UUID NOT NULL,
  professor_id UUID NOT NULL,
  group_id UUID,                       -- NULL = toda a disciplina
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_discipline_professors_discipline_id ON discipline_professors(discipline_id) WHERE deleted_at IS NULL;

-- Grade fixa semanal (versionada por valid_from/valid_until) -----------------
CREATE TABLE schedule_slots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  term_id UUID NOT NULL,
  discipline_id UUID,                  -- NULL para Área Verde
  group_id UUID,                       -- NULL = todo o período
  professor_id UUID,
  room_id UUID,
  kind TEXT NOT NULL DEFAULT 'teorica' CHECK (kind IN ('teorica', 'pratica', 'tutoria', 'area_verde', 'outro')),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),   -- ISO: 1 = segunda
  start_time TIME NOT NULL,            -- hora local (America/Sao_Paulo)
  end_time TIME NOT NULL,
  valid_from DATE NOT NULL,
  valid_until DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CHECK (end_time > start_time)
);
CREATE INDEX idx_schedule_slots_term_weekday ON schedule_slots(term_id, weekday) WHERE deleted_at IS NULL;

-- Agenda: provas, eventos, avulsos e compromissos pessoais -------------------
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ,
  all_day BOOLEAN NOT NULL DEFAULT FALSE,
  discipline_id UUID,
  group_id UUID,
  room_id UUID,
  visibility TEXT NOT NULL DEFAULT 'turma' CHECK (visibility IN ('turma', 'pessoal')),
  owner_user_id UUID,                  -- obrigatório quando pessoal
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CHECK (visibility = 'turma' OR owner_user_id IS NOT NULL)
);
CREATE INDEX idx_events_starts_at ON events(starts_at) WHERE deleted_at IS NULL;
CREATE INDEX idx_events_owner_user_id ON events(owner_user_id) WHERE deleted_at IS NULL AND visibility = 'pessoal';

-- Pendências e diário de aula ------------------------------------------------
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT,
  due_at TIMESTAMPTZ,
  discipline_id UUID,
  group_id UUID,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_tasks_due_at ON tasks(due_at) WHERE deleted_at IS NULL;

CREATE TABLE task_completions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL,
  user_id UUID NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_task_completions_unique ON task_completions(task_id, user_id) WHERE deleted_at IS NULL;

CREATE TABLE class_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  discipline_id UUID NOT NULL,
  group_id UUID,
  class_date DATE NOT NULL,
  summary TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_class_logs_discipline_date ON class_logs(discipline_id, class_date) WHERE deleted_at IS NULL;

-- updated_at automático -----------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'terms','class_groups','students','student_groups','users','sessions','access_requests',
    'professors','rooms','disciplines','discipline_professors','schedule_slots','events',
    'tasks','task_completions','class_logs'
  ] LOOP
    EXECUTE format('CREATE TRIGGER trg_%1$s_updated_at BEFORE UPDATE ON %1$I FOR EACH ROW EXECUTE FUNCTION update_updated_at()', t);
  END LOOP;
END $$;
