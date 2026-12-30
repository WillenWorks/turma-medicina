-- 0030 — Roupa branca, touca e máscara (spec 0033).
-- NULL = não informado (em class_sessions: vale o que está na grade); '{}' = informado que não precisa de nada.
ALTER TABLE schedule_slots ADD COLUMN wear_items TEXT[];
ALTER TABLE class_sessions ADD COLUMN wear_items TEXT[];
ALTER TABLE events ADD COLUMN wear_items TEXT[];
