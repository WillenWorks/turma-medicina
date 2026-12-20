-- 0029 — Datas especiais (spec 0032): tema sazonal (ex.: neve de Natal) e mensagens programadas.
-- site_settings: chave → valor JSON, uma linha por chave (configurações do site inteiro, editadas pelo admin).
-- seasonal_messages: mensagem que sai num horário marcado como aviso para a turma toda (sino, push e, se marcado, e-mail)
-- e aparece uma vez como janela (modal) para cada aparelho. published_at preenchido = já saiu; não se edita mais.
CREATE TABLE site_settings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  key TEXT NOT NULL,
  value JSONB NOT NULL,
  updated_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX idx_site_settings_key ON site_settings(key) WHERE deleted_at IS NULL;
CREATE TRIGGER trg_site_settings_updated_at BEFORE UPDATE ON site_settings FOR EACH ROW EXECUTE FUNCTION update_updated_at();
ALTER TABLE site_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE seasonal_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  publish_at TIMESTAMPTZ NOT NULL,
  show_modal BOOLEAN NOT NULL DEFAULT TRUE,
  send_email BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  announcement_id UUID,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ
);
CREATE INDEX idx_seasonal_messages_due ON seasonal_messages(publish_at) WHERE deleted_at IS NULL AND published_at IS NULL;
CREATE INDEX idx_seasonal_messages_published ON seasonal_messages(published_at) WHERE deleted_at IS NULL AND published_at IS NOT NULL;
CREATE TRIGGER trg_seasonal_messages_updated_at BEFORE UPDATE ON seasonal_messages FOR EACH ROW EXECUTE FUNCTION update_updated_at();
ALTER TABLE seasonal_messages ENABLE ROW LEVEL SECURITY;
