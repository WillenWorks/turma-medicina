# Spec 0007 — Editar provas/eventos e escolher quando avisar

> Status: aprovado em 08/12/2026 · Depende de: 0001, 0003, 0006
>
> Origem: a líder publicou uma prova com a data errada e não conseguiu corrigir — teve de apagar e publicar de novo
> (a turma recebeu dois e-mails de "Nova prova", nenhum dizendo que a data mudou, e os comentários se perderam).

## 1. Editar provas, trabalhos e eventos
- Botão **Editar** no detalhe do evento (ao lado de Apagar), com as mesmas permissões de apagar:
  liderança (admin, líder, vice) edita os da turma; cada pessoa edita os próprios compromissos pessoais.
- O formulário é o mesmo de publicar, já preenchido. Muda: tipo, título, data, horário, dia todo, disciplina, turma, detalhes.
  "Para a turma / Só para mim" **não** muda numa edição (apagar e criar de novo, se for o caso).
- Comentários, id e link continuam os mesmos.
- API: `POST /events/update?id=` com o mesmo corpo de `/events/create` (sem `visibility`) + opções de aviso.

## 2. Opções de aviso (provas, eventos e tarefas — só no que é da turma)

| Caixa | Ao criar | Ao editar |
|---|---|---|
| **Avisar a turma** (no site) | marcada | marcada só se a data/horário (ou prazo) mudou; senão desmarcada |
| **Enviar também por e-mail** | prova e trabalho: marcada · demais: desmarcada | idem, quando "Avisar" estiver marcada |

- "Enviar por e-mail" só fica ativa com "Avisar a turma" marcada.
- Quem publica pode mudar qualquer caixa; a escolha dela vale (o padrão só sugere).
- Preferência pessoal de e-mail (Mais → Perfil) continua valendo.
- Compromisso pessoal nunca gera aviso.
- Público do aviso de edição: turma antiga **e** nova (se a turma mudou) + liderança, nunca quem editou.
- Edição sem nenhuma mudança real não gera aviso, mesmo com a caixa marcada.

### Texto do aviso de edição
- Título: `Alteração: Prova — P1 de Anatomia` / `Alteração: Tarefa — Ler Moore cap. 3`.
- Corpo, se a data mudou: `Nova data: qui 17/12, 08:00 (antes: qui 10/12, 08:00)` (tarefa: "Novo prazo").
  Se outras coisas mudaram junto: `Também mudou: título, detalhes.`
- Corpo, se a data não mudou: `Data: qui 10/12, 08:00 · Mudou: título, detalhes.`
- Tipos novos de aviso: `event_updated`, `task_updated` (sem migração: `kind` é TEXT livre).

## 3. Lembretes acompanham a nova data
- Hoje o lembrete (3 dias / 1 dia antes) é único por item; se a data muda depois de um lembrete, a nova data ficaria sem lembrete.
- Ao mudar a data de um evento (ou o prazo de uma tarefa), as chaves de lembrete já usadas por esse item são "aposentadas"
  (renomeadas com sufixo `:substituido:<timestamp>`): os avisos antigos continuam na lista de cada aluno e os lembretes
  da nova data voltam a sair normalmente.

## 4. Fora do escopo
- Editar materiais, avisos gerais e grade semanal (já existe edição da grade; sem aviso).
- Aviso automático ao apagar.

## Frontend Changes
- `packages/shared`: `eventFields` + `createEventRequest`/`updateEventRequest` com `notify`/`sendEmail`;
  `createTaskRequest`/`updateTaskRequest` com `notify`/`sendEmail`; `emailByDefault(type)`; `AgendaItem.groupId`;
  `NOTIFICATION_KINDS` + `event_updated`, `task_updated`.
- `components/NotifyOptions.tsx` (novo): as duas caixas + dica ("A data mudou — recomendamos avisar a turma").
- `components/EventFormDialog.tsx`: aceita `event` (modo edição), campos de data/hora/tipo controlados para calcular os padrões,
  usa `NotifyOptions` quando "Para a turma".
- `components/EventDetailDialog.tsx`: botão **Editar** → abre o formulário; ao salvar fecha e atualiza a agenda.
- `components/TaskFormDialog.tsx`: `NotifyOptions` (e-mail desmarcado por padrão).
- `pages/AgendaPage.tsx`: monta o formulário só quando aberto (estado sempre limpo).
- `pages/NotificationsPage.tsx`: ícones dos tipos novos.

## Testes (regras puras, `apps/api/test/change-rules.test.ts`)
- Campos alterados (data, título, tipo, detalhes, disciplina, turma); nenhum → lista vazia.
- Texto do aviso com/sem mudança de data, prazo removido/adicionado.
- `emailByDefault`: prova/trabalho sim; demais não.
- Chave aposentada mantém o prefixo e fica diferente da original.
