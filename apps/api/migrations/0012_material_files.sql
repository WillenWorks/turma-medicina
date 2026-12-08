-- 0012 — materiais com categoria e arquivos pequenos enviados ao Supabase Storage (spec 0009).
-- Livros e arquivos grandes continuam como link do Drive; aqui só entram arquivos de até 10 MB.
ALTER TABLE materials DROP CONSTRAINT IF EXISTS materials_kind_check;
ALTER TABLE materials ADD CONSTRAINT materials_kind_check CHECK (kind IN ('drive_file', 'drive_folder', 'link', 'file'));
ALTER TABLE materials ALTER COLUMN url DROP NOT NULL;  -- arquivo enviado não tem link fixo (abre por link assinado)

ALTER TABLE materials ADD COLUMN category TEXT NOT NULL DEFAULT 'outros'
  CHECK (category IN ('pastas', 'livros', 'slides', 'listas', 'resumos', 'roteiros', 'outros'));
ALTER TABLE materials ADD COLUMN storage_path TEXT;
ALTER TABLE materials ADD COLUMN file_name TEXT;
ALTER TABLE materials ADD COLUMN size_bytes BIGINT;
ALTER TABLE materials ADD COLUMN mime_type TEXT;

ALTER TABLE materials ADD CONSTRAINT materials_file_or_url CHECK (
  (kind = 'file' AND storage_path IS NOT NULL AND size_bytes IS NOT NULL) OR (kind <> 'file' AND url IS NOT NULL)
);

UPDATE materials SET category = 'pastas' WHERE kind = 'drive_folder';

CREATE INDEX idx_materials_discipline_category ON materials(discipline_id, category) WHERE deleted_at IS NULL;
CREATE INDEX idx_materials_files ON materials(size_bytes) WHERE deleted_at IS NULL AND kind = 'file';
