# Spec 0032 — Datas especiais: tema sazonal e mensagens programadas

Pedido do Willen (20/12/2026): Natal e Ano Novo para a turma do t1.

## O que faz
- **Tema sazonal** (Admin → Datas especiais → Tema do site: Desligado | Natal). Ligado, todo mundo vê neve caindo
  de leve (claro e escuro) e um montinho de neve em cima da logo. O montinho embrulha qualquer logo (`SnowCap`), então
  continua funcionando se a logo mudar.
  - Não atrapalha o uso: `pointer-events: none`, `aria-hidden`, abaixo do cabeçalho/barra de baixo (z-index 5) e das
    janelas (`<dialog>` fica na camada de cima), metade dos flocos no celular, some com `prefers-reduced-motion`.
  - Guardado em `site_settings` (chave `seasonal_theme`), lido por `GET /site/settings`.
- **Mensagens programadas** (Admin → Datas especiais → Mensagens programadas), com modelos prontos de Natal
  (24/12 12:00) e Ano Novo (31/12 12:00), horário de Brasília.
  - No horário, uma rotina de 1 min reserva a mensagem (`published_at`, UPDATE condicional: sai uma vez só, mesmo com
    duas rodando) e publica um aviso para o período todo (`announcements` + `notifications`, tipo `announcement`):
    sino, Avisos, push conforme a escolha de cada um (categoria avisos, silêncio noturno respeitado) e e-mail se marcado.
  - Janela (modal) uma vez por aparelho: `GET /seasonal-messages/current` devolve as publicadas há menos de 7 dias com
    janela; o site guarda um cookie `turma_msg_<8 chars do id>=1` (1 ano, sem dado pessoal) ao fechar. Espera o aviso
    "site em construção" de primeira visita para não abrir duas janelas juntas.
  - Antes de sair: editar, cancelar (soft delete), ver a janela e "Testar no meu celular" (push só para o admin).
    Depois de sair vira aviso e não se edita mais.

## Banco
Migração `0029_seasonal.sql`: `site_settings` e `seasonal_messages`, RLS ligado, sem FK, índices parciais.

## API
`GET /site/settings`, `GET /seasonal-messages/current` (logado); `POST /admin/site-settings`,
`GET /admin/seasonal-messages`, `POST /admin/seasonal-messages/{create,update,delete,preview-push}` (admin).

## Testes
`apps/api/test/seasonal-rules.test.ts`, `apps/api/test/integration/seasonal.int.test.ts`, `apps/web/src/lib/seasonal.test.ts`.
