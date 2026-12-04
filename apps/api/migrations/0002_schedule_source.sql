-- 0002 — origem de cada linha da grade (ex.: 'horario-2026-11-23'), para substituir uma versão inteira do horário.
ALTER TABLE schedule_slots ADD COLUMN source TEXT;
CREATE INDEX idx_schedule_slots_source ON schedule_slots(source) WHERE deleted_at IS NULL;
