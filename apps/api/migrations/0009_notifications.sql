-- 0009 — avisos internos (central + toasts), fila de e-mail e preferências.

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  kind TEXT NOT NULL,                      -- announcement | event_created | task_created | session_changed | group_added | reminder_event | reminder_task
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,                               -- caminho dentro do site, ex.: /aula?slot=…&data=…
  dedupe_key TEXT,                         -- evita lembrete repetido
  read_at TIMESTAMPTZ,
  email_status TEXT NOT NULL DEFAULT 'skipped' CHECK (email_status IN ('pending', 'sent', 'failed', 'skipped')),
  email_attempts INTEGER NOT NULL DEFAULT 0,
  email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_notifications_user_created ON notifications(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_notifications_user_unread ON notifications(user_id) WHERE deleted_at IS NULL AND read_at IS NULL;
CREATE INDEX idx_notifications_email_pending ON notifications(created_at) WHERE deleted_at IS NULL AND email_status = 'pending';
CREATE UNIQUE INDEX idx_notifications_dedupe_unique ON notifications(user_id, dedupe_key) WHERE deleted_at IS NULL AND dedupe_key IS NOT NULL;
CREATE TRIGGER trg_notifications_updated_at BEFORE UPDATE ON notifications FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TABLE announcements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  group_id UUID,                           -- NULL = todo o período
  send_email BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_announcements_created ON announcements(created_at DESC) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_announcements_updated_at BEFORE UPDATE ON announcements FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE users ADD COLUMN notify_email BOOLEAN NOT NULL DEFAULT TRUE;

-- Mesma proteção das demais tabelas no Supabase.
DO $$
BEGIN
  EXECUTE 'ALTER TABLE notifications ENABLE ROW LEVEL SECURITY';
  EXECUTE 'ALTER TABLE announcements ENABLE ROW LEVEL SECURITY';
END $$;
