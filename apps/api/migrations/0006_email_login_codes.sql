-- 0006 — códigos de login enviados por e-mail.

CREATE TABLE email_login_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_email_login_codes_email_created ON email_login_codes(LOWER(email), created_at DESC) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_email_login_codes_updated_at BEFORE UPDATE ON email_login_codes FOR EACH ROW EXECUTE FUNCTION update_updated_at();
