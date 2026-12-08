# Spec 0011 — Edição segura: desfazer, histórico de alterações e duplicar

> Status: implementado em 08/12/2026 · Épico 0001 · Depende de: 0007

## 1. Desfazer ao apagar
- Ao apagar prova/evento, tarefa ou material: toast "Prova apagada — **Desfazer**" por 8 s.
- `POST /events/restore?id=`, `/tasks/restore?id=`, `/materials/restore?id=`: mesma permissão de apagar,
  só até **10 min** depois de apagado (soft delete torna isso simples). Arquivo do Storage só é removido
  de verdade depois desse prazo (limpeza no processo periódico).

## 2. Histórico de alterações
- Tabela `change_log` (id, entity_type `event|task|material`, entity_id, user_id, action
  `created|updated|deleted|restored`, changes JSONB `[{field, before, after}]` com valores já legíveis,
  created_at, …) + RLS. Gravada pelo manager na mesma transação da mudança.
- No detalhe do item: "Histórico" recolhível — "Larissa · 08/12 14:02 — data: qui 10/12 08:00 → qui 17/12 08:00".
  Visível para quem vê o item. `GET /history?type=&id=`.

## 3. Duplicar
- Botão **Duplicar** (liderança) no detalhe da prova/evento e no cartão da tarefa: abre o formulário de criação
  preenchido com tudo menos a data/turma em destaque para trocar. Sem endpoint novo (usa `create`).
  Útil quando a mesma prova acontece para A e B em dias diferentes.

## Frontend Changes
- `Toasts`: ação opcional (botão no toast). `EventDetailDialog`, `TaskCard`, `Materials`: desfazer e duplicar.
- `components/ChangeHistory.tsx` (novo).

## Testes
- Janela de restauração (dentro/fora dos 10 min, nunca apagado).
- Diferença legível para o histórico (reaproveita `changedFields` da 0007).

## Notas da implementação
- O histórico é gravado **logo depois** da mudança, não na mesma transação: os repositórios abrem as próprias
  transações e não há transação entre repositórios no projeto. Falha ao gravar o histórico vai para o log e
  não desfaz a mudança (o histórico é secundário).
- Edição sem mudança real não gera linha. Criar/apagar/desfazer geram linhas sem detalhes.
- Tarefa: o histórico aparece ao abrir os comentários do cartão; material: no diálogo de edição.
- Duplicar tarefa não leva a aula de origem (a cópia costuma ser para a outra turma, em outra aula).
- Limpeza dos arquivos apagados: a cada 10 min (`purgeDeletedFiles`), coluna `materials.file_purged_at`.
