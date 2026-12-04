-- 0005 — comentários e link secreto da agenda (.ics).

CREATE TABLE comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  target_type TEXT NOT NULL CHECK (target_type IN ('task', 'session', 'event')),
  target_id TEXT NOT NULL,                 -- uuid da tarefa/evento, ou 'slotId:AAAA-MM-DD' da aula
  user_id UUID NOT NULL,
  body TEXT NOT NULL,
  edited_at TIMESTAMPTZ,
  deleted_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_comments_target ON comments(target_type, target_id, created_at) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_comments_updated_at BEFORE UPDATE ON comments FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Só o hash fica no banco: quem tem o link vê a agenda daquela pessoa.
ALTER TABLE users ADD COLUMN calendar_token_hash TEXT;
CREATE UNIQUE INDEX idx_users_calendar_token_hash_unique ON users(calendar_token_hash) WHERE deleted_at IS NULL AND calendar_token_hash IS NOT NULL;
