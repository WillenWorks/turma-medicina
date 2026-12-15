# 0030 — Painel da plataforma (adoção, uso e tendência)

**Branch:** `plataforma` (não vale para o t1). **Quem vê:** só o dono da plataforma (`isPlatformAdmin`), só no endereço da plataforma.

## Objetivo
Dar ao responsável pela MemoryMed uma visão técnica de cada turma e da soma: quantos alunos estão na lista, quantos ativaram a conta,
quantos usam o site por semana e por dia, o que fazem, se o uso está subindo ou caindo e se o piloto bate a meta do plano
(70% dos alunos ativos por 8 semanas seguidas).

## Dados
- Nova tabela de turma `user_activity_days` (migração 0027): uma linha por conta e dia (data em America/Sao_Paulo), gravada no
  primeiro pedido autenticado do dia (`ActivityRecorder`, com cache em memória). Só a data; nada de hora, IP ou página.
  Entra em "Baixar meus dados" (`dias_de_uso`) e é apagada em "Excluir conta". Aviso de privacidade atualizado.
- Ações já existentes contam como uso: sessões criadas (login), tarefas concluídas, revisões, compromissos pessoais, comentários, mural.
- Só alunos da lista (cursando) com conta vinculada. Janela: 12 semanas (seg.–dom.).

## Métricas e modelos (`lib/platform-metrics.ts`, `lib/stats.ts`, puros e testados)
- Ativos por semana (WAU) e % da lista; ativos por dia (28 dias); ativos em 28 dias; fidelidade = média diária ÷ ativos em 28 dias.
- Intervalo de Wilson (95%) para ativação e ativos na semana.
- Tendência: regressão linear (MQO) das últimas até 8 semanas completas; inclinação com IC 95% (t de Student) e R².
- Previsão: Holt (α 0,5, β 0,3), 4 semanas, faixa ±1,96·σ·√h (σ dos erros de um passo, sem os 2 primeiros de aquecimento).
- Funil: lista → com conta → ativos 28 dias → ativos 7 dias → habituais (todas as 4 últimas semanas completas).
- Retenção por semana de entrada (+1 a +4 semanas).
- Situação: saudável (≥70% e sem queda significativa), em risco (<40% ou IC da inclinação todo < 0), atenção (demais).
- Publicações da liderança nos últimos 28 dias, por tipo.

## API
`GET /platform/dashboard` → `{ generated_at, today, pending_cohort_requests, platform, cohorts[] }`. Cada turma é lida no seu
contexto (`runWithCohort`, RLS). 401 sem sessão, 403 sem ser dono da plataforma, 404 no endereço de uma turma.

## Tela
Mais → Painel da plataforma (`/plataforma/painel`). Filtro "Ver" (plataforma ou uma turma), indicadores com IC, linha semanal com
previsão e meta, barras diárias, barras empilhadas por tipo de ação (paleta categórica validada, legenda), funil, mapa de calor
de retenção, tabela das turmas com minigráfico e situação (ícone + texto), publicações e "Como os números são calculados".
Todo gráfico tem "Ver tabela"; dica ao passar o mouse; modo escuro com cores próprias.

## Testes
`test/stats.test.ts`, `test/platform-metrics.test.ts`, `test/integration/platform-dashboard.int.test.ts`.
