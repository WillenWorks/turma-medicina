-- 0011 — preferências da pessoa (spec 0008): tema, tamanho do texto, visão da agenda e, depois, canais de aviso.
-- Guarda só o que ela mudou; os padrões ficam no código (resolvePreferences), então opções novas não pedem migração.
ALTER TABLE users ADD COLUMN preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
