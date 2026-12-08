-- 0015 — Push (Web Push/VAPID), canais por tipo de aviso, silêncio noturno e resumo diário (spec 0013).

CREATE TABLE push_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL,
  endpoint TEXT NOT NULL,                  -- endereço do serviço de push do navegador (único por aparelho/navegador)
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  device_name TEXT NOT NULL,               -- "Android · Chrome", mostrado em Configurações
  last_success_at TIMESTAMPTZ,
  failure_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_push_subscriptions_endpoint_unique ON push_subscriptions(endpoint) WHERE deleted_at IS NULL;
CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_push_subscriptions_updated_at BEFORE UPDATE ON push_subscriptions FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Estado do push de cada aviso: held = guardado pelo silêncio noturno até push_after.
ALTER TABLE notifications ADD COLUMN push_status TEXT NOT NULL DEFAULT 'skipped'
  CHECK (push_status IN ('pending', 'sent', 'skipped', 'held', 'failed'));
ALTER TABLE notifications ADD COLUMN push_after TIMESTAMPTZ;
ALTER TABLE notifications ADD COLUMN push_attempts INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_notifications_push_queue ON notifications(push_after) WHERE deleted_at IS NULL AND push_status IN ('pending', 'held');

-- E-mail "no resumo diário": fica guardado (digest) até o resumo das 20:00.
ALTER TABLE notifications DROP CONSTRAINT notifications_email_status_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_email_status_check
  CHECK (email_status IN ('pending', 'sent', 'failed', 'skipped', 'digest'));
CREATE INDEX idx_notifications_email_digest ON notifications(user_id) WHERE deleted_at IS NULL AND email_status = 'digest';

-- Data local (YYYY-MM-DD) do último resumo enviado: no máximo um por pessoa por dia.
ALTER TABLE users ADD COLUMN last_digest_on TEXT;

-- Quem tinha desligado os e-mails continua sem e-mail, agora em todos os tipos.
UPDATE users
SET preferences = jsonb_set(
  preferences,
  '{notifications}',
  COALESCE(preferences->'notifications', '{}'::jsonb) || jsonb_build_object('email', jsonb_build_object(
    'provas', 'desligado', 'tarefas', 'desligado', 'aulas', 'desligado',
    'avisos', 'desligado', 'grupos', 'desligado', 'lembretes', 'desligado'))
)
WHERE notify_email = FALSE;

DO $$
BEGIN
  EXECUTE 'ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY';
END $$;
