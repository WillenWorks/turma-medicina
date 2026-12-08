-- 0018 — Entrar com senha (spec 0017).
-- Senha em tabela própria (só o hash scrypt); falhas de login por e-mail; sessão restrita de "Esqueci a senha".

CREATE TABLE user_passwords (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  password_hash TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_user_passwords_user_unique ON user_passwords(user_id) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_user_passwords_updated_at BEFORE UPDATE ON user_passwords FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Uma linha por senha errada (também para e-mail sem conta, para o bloqueio não revelar quem é cadastrado).
CREATE TABLE login_failures (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_login_failures_email ON login_failures(email, created_at) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_login_failures_updated_at BEFORE UPDATE ON login_failures FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Sessão aberta pelo código para quem já tem senha: só serve para criar a senha nova.
ALTER TABLE sessions ADD COLUMN requires_password BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN EXECUTE 'ALTER TABLE user_passwords ENABLE ROW LEVEL SECURITY'; END $$;
DO $$ BEGIN EXECUTE 'ALTER TABLE login_failures ENABLE ROW LEVEL SECURITY'; END $$;
