# Spec 0010 — Agenda: visões Lista/Dia/Semana/Mês, filtro por disciplina e busca

> Status: implementado em 08/12/2026 · Épico 0001 · Depende de: 0008

Referências de padrão: Google Agenda (Programação/Dia/Semana/Mês) e Calendário do iPhone no celular
(mês com pontos + lista do dia selecionado, porque texto não cabe em células de 375 px).

## 1. Visões
| Visão | Celular | Computador |
|---|---|---|
| **Lista** | Daqui para frente, agrupado por dia, carrega mais 14 dias ao rolar; dias vazios omitidos | igual, mais largo |
| **Dia** | Linha do tempo 07h–23h, linha da hora atual, itens "dia todo" no topo; setas/deslizar trocam o dia | igual |
| **Semana** | A visão atual (dias empilhados) | grade de 7 colunas por horário |
| **Mês** | Grade 6×7 com pontos coloridos por disciplina (dourado = prova); toque no dia mostra a lista dele | grade com títulos curtos nas células |

- Seletor no topo (controle segmentado). Endereço guarda tudo: `/agenda?visao=mes&data=2026-12-08&disciplina=…`.
- Sem `visao` no endereço → preferência `agendaView` (0008), padrão **semana**.
- "Hoje" volta para a data atual em qualquer visão.

## 2. Filtro por disciplina
- Fileira de chips com as disciplinas; vale em todas as visões; fica no endereço.

## 3. Busca
- Ícone de lupa no topo → `/buscar?q=`. Procura em provas/eventos, tarefas e materiais visíveis para a pessoa
  (mesmo escopo de turma da agenda/tarefas), sem diferenciar acentos e maiúsculas (`unaccent`).
- `GET /search?q=` (mín. 2 letras, máx. 20 resultados por tipo), resultados agrupados por tipo com data.
- Tocar no resultado abre o item (detalhe do evento, tarefa na lista, material no link).

## API
- `/agenda` continua (máx. 62 dias cobre o mês de 42 dias). Lista usa janelas de 14 dias.
- `GET /search` novo; migração 0013 cria a extensão `unaccent`.

## Frontend Changes
- `pages/AgendaPage.tsx` vira casca com seletor + `components/agenda/{ListView,DayView,WeekView,MonthView}.tsx`.
- `components/DisciplineChips.tsx`, `pages/SearchPage.tsx`, lupa no `AppShell`.
- Configurações (0008): "Visão padrão da agenda".

## Testes
- Funções puras de datas: grade do mês (semana começa na segunda; dias de fora do mês), janelas da lista,
  posição/altura no dia (minutos → %), agrupamento por dia; termo de busca normalizado.

## Notas da implementação
- **Semana no computador** manteve os cartões em colunas (segunda a sábado; domingo só quando tem algo) em vez de
  uma grade por horário: a grade por horário já existe na visão **Dia**, e os cartões são o que a turma conhece.
- **Busca**: cada palavra precisa aparecer no item (título, descrição ou disciplina), em qualquer ordem;
  também acha **disciplinas**. Resultado de tarefa abre `/tarefas?tarefa=<id>` (rola e destaca); de prova/evento,
  a visão Dia daquela data.
- **Mês** no computador mostra os eventos por extenso e só a **contagem** de aulas (a grade encheria as células).
- Migração 0013: em produção a extensão `unaccent` e `f_unaccent` foram criadas pelo admin do Supabase, porque o
  usuário da API (`turma_api`) não é superusuário; a migração é condicional.
