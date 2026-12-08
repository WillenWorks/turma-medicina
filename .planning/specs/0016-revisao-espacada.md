# 0016 — Sugestão de revisão espaçada

> Status: **implementado em 08/12/2026** (pendências técnicas, item 3) · Depende de: 0003 (diário), 0008 (configurações), 0010 (agenda)

## Ideia
Revisar o conteúdo de uma aula **1 dia, 1 semana e 1 mês** depois dela fixa muito melhor do que reler tudo
na véspera da prova. O site já sabe quais aulas cada aluno teve (grade + exceções) e o que foi dado (diário):
basta lembrar, no dia certo, o que revisar.

## Regras (`apps/api/src/lib/review-rules.ts`, testes primeiro)
- **Unidade de revisão** = disciplina + data da aula (3 aulas de Anatomia na mesma manhã = 1 revisão).
  Entram as aulas da grade do aluno (mesma visão "minhas turmas" da agenda) com disciplina, **não canceladas**,
  em datas passadas. Área Verde e eventos não entram.
- **Etapas:** `1d`, `7d`, `30d` (dias corridos depois da aula). A revisão "vence" em data da aula + etapa.
- **Lista de hoje:** revisões que vencem hoje **ou nos 2 dias anteriores** (atrasadas, marcadas como tal) e que a
  pessoa ainda não marcou. Ordem: as de **hoje** primeiro (1 dia → 1 semana → 1 mês), depois as atrasadas, das mais
  recentes para as mais antigas (quem ficou dias sem abrir o site não fica preso às mais velhas). No máximo **8** itens; o resto vira
  "+ N revisões".
- Uma marca vale só para aquela etapa (marcar a de 1 dia não some com a de 1 semana).
- Quem não tem matrícula (admin sem aluno) não recebe sugestões.

## Preferências (Configurações → Estudo)
`preferences.study = { reviews: boolean, steps: ('1d'|'7d'|'30d')[] }` — padrão: ligado, as três etapas.

## Banco — migração `0017_review_marks.sql`
`review_marks`: `user_id`, `discipline_id`, `class_date DATE`, `step TEXT CHECK (1d|7d|30d)`, base padrão
(soft delete; desmarcar = apagar). Índice único parcial (user_id, discipline_id, class_date, step) onde
`deleted_at IS NULL`. RLS ligado.

## API
- `GET /reviews/today` → `{ items: ReviewItem[], more: number }`
  `ReviewItem = { disciplineId, disciplineShortName, color, classDate, step, dueDate, overdue, summary, slotId }`
  (`summary` = começo do diário daquela aula, se houver; `slotId` = 1ª aula do dia, para o link "Ver aula").
- `POST /reviews/mark` `{ discipline_id, class_date, step, done }` → `{ done }`. Só aceita etapa/aula que a pessoa
  teve (validação pela mesma regra).

## Site
- **Hoje:** cartão "Revisar hoje" (some quando não há nada ou a pessoa desligou). Cada item: cor e nome da
  disciplina, "aula de qua 01/12 · 1 semana" (+ "atrasada"), 2 linhas do diário, caixa **Revisado** (otimista,
  com desfazer pela própria caixa) e link **Ver aula** (`/aula?slot=&data=`). Funciona sem internet (cópia local).
- **Configurações → Estudo:** ligar/desligar e escolher as etapas.

## Fora do escopo
- Revisão em push/e-mail (dá para entrar no resumo das 20:00 depois, se a turma pedir).
- Cartões/flashcards, cronograma de provas.

## Testes
- Regras: agrupamento por disciplina+data, canceladas fora, vencimento/atraso, limite e ordem, etapas escolhidas.
- Integração: marcar/desmarcar, unicidade, item marcado some da lista, validação de aula inexistente.
- Ponta a ponta no navegador: cartão em Hoje, marcar, Configurações.

## Notas de implementação (08/12/2026)
- A ordem mudou durante os testes: com ~4 disciplinas por dia são ~12 revisões/dia; "atrasadas primeiro" faria
  quem passou 2 dias sem abrir o site ver só as velhas. Ficou: as de hoje primeiro, depois as atrasadas recentes.
- A marca vai para o cache do React Query (que é também a cópia sem internet): recarregar mostra o mesmo estado
  do servidor; o item marcado fica riscado até a próxima busca (dá para desmarcar).
- Itens sem diário não mostram texto extra (o cartão fica curto no celular).
