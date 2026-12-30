# Spec 0033 — Roupa branca, touca e máscara nas aulas

Pedido do Willen (30/12/2026): o aluno olha a aula do dia e sabe se vai de roupa branca e/ou leva touca e máscara.
A mesma disciplina (ex.: Anatomia) tem dia teórico em sala e dia de laboratório. Tudo o que já foi cadastrado,
inclusive aula passada, precisa poder ser editado.

## Decisão: na aula, não no grupo
- **Padrão na aula da grade** (`schedule_slots.wear_items`) + **ajuste por dia** (`class_sessions.wear_items`), o mesmo
  modelo de sala e horário (decisão 6). A linha da grade já tem turma/subturma, então A1 e B2 podem ter exigências diferentes.
- No grupo (turma/subturma) ou na disciplina ficaria errado: os mesmos alunos têm dia de sala e dia de laboratório.
- Também em eventos da agenda (`events.wear_items`), porque aula extra e prova prática são eventos, não linhas da grade.

## Regras
- Itens: `roupa_branca`, `touca`, `mascara`; cada um vale sozinho ou junto com os outros.
- `NULL` = não informado (na ocorrência: vale o da grade). `[]` = informado que não precisa de nada.
- Ajuste do dia igual ao da grade é gravado como `NULL` (volta a acompanhar a grade).
- "Todas as semanas" muda a própria linha da grade, **sem dividir a linha**: vale para as aulas passadas e futuras dela, e
  desfaz o ajuste do dia aberto. Dias ajustados à parte continuam como estão. Funciona em linha já encerrada.
- Sem bloqueio por data. **Não gera aviso nem e-mail** (preencher a grade seriam dezenas). Em eventos vale a caixa
  "Avisar a turma", como nos outros campos.
- Editar a aula na grade "desta data em diante" copia os itens para a linha nova.
- Quem edita: `canPublish` (admin, líder, vice).

## Telas
- Cartão da aula (Hoje e Agenda), tela da aula, detalhe do evento e arquivo `.ics` mostram os itens.
- Tela da aula → "O que levar": só este dia | todas as semanas. Grade semanal → ícone de camiseta em cada aula.

## API
`POST /sessions/wear-items` `{slot_id, date, wear_items, scope: 'session'|'slot'}`; `POST /schedule/slots/wear-items?id=`
`{wear_items}`; `wear_items` opcional em `/schedule/slots/create`, `/events/create` e `/events/update` (omitido = não mexe).

## Banco
Migração `0030_wear_items.sql` (a branch `plataforma` está na 0028; 0029 e 0030 são só do t1).

## Testes
`apps/api/test/wear-items.test.ts`, `apps/api/test/integration/wear-items.int.test.ts`.
