-- 0010 — papel atribuído pela matrícula (ex.: vice-líder definida antes de a aluna entrar no site).
ALTER TABLE students ADD COLUMN granted_role TEXT CHECK (granted_role IS NULL OR granted_role IN ('admin', 'lider', 'vice_lider'));
