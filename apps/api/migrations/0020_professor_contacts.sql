-- 0020 — Contatos dos professores (spec 0021).
-- E-mails (um professor pode ter mais de um) e WhatsApp (só dígitos, com DDI), editáveis pela liderança e pelo admin.
-- Dado pessoal do professor: aparece só para quem entrou no site (ver aviso de privacidade).

ALTER TABLE professors ADD COLUMN title TEXT NOT NULL DEFAULT 'professor' CHECK (title IN ('professor', 'professora'));
ALTER TABLE professors ADD COLUMN emails TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE professors ADD COLUMN whatsapp TEXT CHECK (whatsapp IS NULL OR whatsapp ~ '^[0-9]{8,15}$');
ALTER TABLE professors ADD COLUMN updated_by UUID;

ALTER TABLE discipline_professors ADD COLUMN updated_by UUID;
CREATE INDEX idx_discipline_professors_professor_id ON discipline_professors(professor_id) WHERE deleted_at IS NULL;
