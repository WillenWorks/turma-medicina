-- 0023 — Configuração por turma (spec 0022, fase 2d): nome exibido e frase da tela de entrada da turma padrão da
-- plataforma (antes fixos no site). O t1 de produção NÃO usa esta plataforma (decisão de 15/12/2026). Domínio do e-mail e papéis da turma 1 continuam vindo do .env quando não gravados aqui.
UPDATE cohorts
SET settings = settings
      || jsonb_build_object('display_name', 'Turma de demonstração', 'tagline', 'Agenda, turmas e materiais da turma.'),
    updated_at = NOW()
WHERE id = '00000000-0000-4000-8000-000000000001' AND NOT (settings ? 'display_name');
