# Spec 0001 — Turma Medicina (Unifacvest 2026–2032)

> Status: rascunho para validação (Gate 1) · Data: 2026-12-04 · Autor: admin/TI da turma

## 1. Problema

O Unimestre (sistema oficial) mostra matrícula, notas e frequência, mas **não** organiza o dia a dia da turma:
o que foi dado em cada aula, o que está pendente, onde fica cada material, quando é a próxima prova,
qual subturma (A1/A2/B1/B2) tem aula com qual professor e em que sala. Hoje tudo isso está espalhado
em PDFs, planilhas, Drive e grupos de WhatsApp — e muda (os horários de 17/11 e 23/11 já divergem).

## 2. Objetivo

Um site responsivo (celular primeiro), privado para a turma, que responda em menos de 5 segundos:

1. **"O que eu tenho hoje / esta semana?"** — agenda filtrada pela *minha* turma e subturma.
2. **"O que ficou pendente?"** — tarefas e leituras por disciplina, com check pessoal de concluído.
3. **"O que foi dado na aula X?"** — diário de aula + materiais vinculados.
4. **"Quando é a próxima prova/evento?"** — linha do tempo de avaliações e eventos.
5. **"Onde está o arquivo?"** — repositório por disciplina, apontando para o Google Drive.

Uso **contínuo durante os 12 períodos** (2026/2 → 2032/1): o modelo de dados é por período letivo.

## 3. Usuários e papéis

| Papel | Quem | Pode |
|---|---|---|
| `admin` | TI da turma (você) | Tudo: importar alunos, gerir papéis, horários, Drive, moderação |
| `lider` / `vice_lider` | Líder e vice da turma | Publicar eventos, provas, tarefas, diário de aula, materiais; moderar comentários |
| `aluno` | Alunos vinculados ao relatório | Ver tudo da turma, comentar, marcar tarefas como feitas, criar **compromissos pessoais** (estudo/revisão) visíveis só para si |
| — | Professores | Sem acesso (por enquanto) |

## 4. Acesso (regra central)

- Login **somente** com Google, conta `@unifacvest.edu.br` (claim `hd` verificado no backend, não só no front).
- Não cadastramos todos antecipadamente: o admin **importa o relatório de alunos** (CSV gerado do PDF).
  No primeiro login o sistema tenta **vincular** a conta Google a uma linha do relatório:
  1. Já vinculada → entra.
  2. Nome do Google (completo, ou primeiro + último nome; sem acento e ignorando "de/da/dos") identifica
     **exatamente um** aluno, ainda não vinculado → vincula automaticamente.
  3. Senão → tela "Confirme sua matrícula": aluno informa o código; vincula se o código existe, está livre
     e o nome bate pelo menos no primeiro + último nome.
  4. Senão → cria **pedido de acesso** pendente; admin aprova/recusa no painel.
- Aluno com situação diferente de `CURSANDO` não entra.
- Sessão por cookie `httpOnly` + tabela `sessions` (revogável: o admin pode derrubar um acesso).

## 5. Estrutura acadêmica (do material recebido)

- **Período 1 — 2026/2**, 51 alunos: Turma **A** (25) → A1 (13), A2 (12); Turma **B** (26) → B1 (13), B2 (13).
- As subturmas são as mesmas em Habilidades Clínicas e em Integração de Saberes (conferido nos PDFs).
- Disciplinas (planilha `horários turma medicina.xlsx`):

| Código | Disciplina | Professor(es) |
|---|---|---|
| EN15 | Anatomia Humana | Susan Bezerra Chaves Carsten |
| EN120 | Embriologia Humana | Alexandre Antunes Ribeiro Filho |
| N40206 | Histologia Humana | Daniely Neckel Rosini |
| MED02 | Fisiologia Humana Integrada I | Christiano de Figueiredo Spindler |
| MED03 | Bases Celulares e Moleculares I | Gabriella Bassi das Neves |
| MED04 | Introdução à Medicina e Inovação em Saúde | João Pedro Gaio Meireles Rosado |
| MED05 | Habilidades Clínicas e Atitudes I | Priscila F. R. Palma (A1/A2) · Eduardo de Souza Andrade (B1/B2) |
| MED06 | Integração Ensino-Serviço-Comunidade I (IESC) | Andreia Valeria de Souza Miranda |
| MED07 | Inglês para Comunicação Médica e Acadêmica I | Robson Vandré da Cruz |
| MED08 | Desenvolvimento Profissional I | Igor Salmoria (confirmado em 04/12) |
| MED09 | Integração de Saberes e Práticas em Saúde I (Tutoria/PBL) | Daniela Rosa de Oliveira · Natiele da Silva Galvan |
| MED101 | Atividade Curricular de Extensão I | Fabiana Medeiros Branco |

- **Área Verde** = horário protegido de estudo → aparece na agenda como bloco próprio (sugestão de estudo, não aula).

## 6. Funcionalidades por fase

### Fase 1 — MVP (agora)
- Login Google + vínculo com o relatório + pedidos de acesso.
- Painel "Hoje": aulas do dia da minha subturma, próximas provas (14 dias), tarefas pendentes.
- Agenda semanal/mensal (grade fixa recorrente + eventos avulsos), filtros por turma/subturma/disciplina.
- Disciplinas: professor(es), sala, próximos eventos, tarefas, materiais.
- Turmas: quem está em cada subturma (só nomes).
- Publicação (líder/vice/admin): evento, prova, tarefa, diário de aula ("o que foi feito hoje").
- Compromissos pessoais do aluno (estudo, revisão).

### Fase 2 — Colaboração
- Comentários em eventos/tarefas/diário (com moderação).
- Check de tarefa por aluno + "% da turma concluiu" (anônimo).
- Materiais: links do Drive com prévia; organização por disciplina/semana.
- Exportar agenda (.ics) para Google Agenda/celular.

### Fase 3 — Google Drive integrado
- Admin conecta **uma** conta Google (escopo `drive.file`, não exige verificação do Google).
- Upload pelo site → pasta `Medicina 2026-2032/<período>/<disciplina>/` no Drive do admin.
- Arquivos ficam **privados** no Drive; o backend serve o download só para alunos logados (proxy).

### Fase 4 — Qualidade de vida
- Notificações (e-mail/PWA push) de prova em 7/3/1 dias.
- PWA instalável e leitura offline da agenda.
- Revisão espaçada: ao registrar o diário de aula, sugerir revisões em D+1, D+7, D+30.

## 7. Referências de produtos semelhantes (o que copiar de cada um)

| Produto | Ideia aproveitada |
|---|---|
| **My Study Life** | Grade com rotação/subturmas, tarefas e provas ligadas à disciplina |
| **Google Agenda** | Visões dia/semana/mês, cor por disciplina, exportação `.ics` |
| **Google Classroom** | Mural + materiais por tópico; Drive como armazenamento |
| **Canvas LMS** | "To-Do" unificado e calendário que agrega provas de todas as disciplinas |
| **Notion (planner estudantil)** | Diário de aula e checklist de revisão |
| **Moodle** | Papéis e permissões por contexto (turma/subturma) |

## 8. Requisitos não funcionais

- Celular primeiro (375px), tablet (768px) e desktop (1440px); toques de 44px; contraste AA.
- Página inicial < 200 KB de JS comprimido; navegação SPA sem recarregar.
- **LGPD**: relatório de alunos fica em `data/private/` (fora do git); exibimos só nome; matrícula só para admin.
- Todas as datas em UTC no banco/API; exibição em `America/Sao_Paulo`.
- Tudo roda localmente com `docker compose` + `npm run dev`.

## 9. Fora do escopo (por ora)

Notas e frequência (isso é do Unimestre), acesso de professores, chat em tempo real, app nativo.

## 10. Decisões e perguntas em aberto

Decidido em 04/12/2026:
- Horário vigente: **unificado dos docentes de 23/11** (carregado como `horario-2026-11-23`).
- Admin: willen.leolatto.aluno@ · Líder: larissa.sartor.aluno@ (via `ADMIN_EMAILS` / `LIDER_EMAILS` no .env).
- Desenvolvimento Profissional I: Prof. Igor Salmoria.

Em aberto:
1. Vice-líder (e-mail institucional).
2. Salas e locais de cada aula (os PDFs não trazem sala).
3. Divergências entre o unificado e o PDF da Turma B (ambos 23/11) — seguimos o unificado:
   - Embriologia (seg): unificado separa A 14h–15h e B 15h–16h; PDF da Turma B diz A e B juntas 14h–16h.
   - Habilidades (qua 18h15): unificado diz B2; PDF da Turma B diz B1 (provável erro de digitação, pois B1 já tem aula qua 10h15).
4. Projeto no Google Cloud: conta institucional (Interno) ou pessoal (Externo) — Willen verificando.
