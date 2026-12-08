# Plano 0001 — Arquitetura e MVP

> Spec: `.planning/specs/0001-turma-medicina-mvp.md`

## 1. Arquitetura

```
┌──────────────── navegador (celular/desktop) ────────────────┐
│ apps/web  — React 19 + Vite + TypeScript (SPA)               │
│   React Router · TanStack Query · Tailwind CSS v4            │
│   Botão "Entrar com Google" (Google Identity Services)       │
└───────────────┬──────────────────────────────────────────────┘
                │ HTTPS, JSON snake_case, cookie de sessão httpOnly
┌───────────────▼──────────────────────────────────────────────┐
│ apps/api  — Node 24 + Fastify 5 + TypeScript                  │
│   routes/   (HTTP, validação zod, autenticação)  ≈ Controller │
│   managers/ (regras de negócio, permissões)       ≈ Manager   │
│   repositories/ (SQL via Drizzle)                 ≈ Repository│
│   services/ (Google: verificar token, Drive)      ≈ Service   │
└───────────────┬──────────────────────────────────────────────┘
                │
┌───────────────▼───────────────┐      ┌───────────────────────┐
│ PostgreSQL 16 (Docker)        │      │ Google (OAuth + Drive)│
└───────────────────────────────┘      └───────────────────────┘

packages/shared — enums e esquemas zod usados por front e back
```

Por que essas escolhas:
- **SPA (Vite) + API separada** em vez de Next.js: você pediu front e back desacoplados; a SPA é estática
  (hospedagem grátis) e a API pode mudar de lugar sem afetar o front.
- **Fastify + Drizzle**: leve, rápido, SQL explícito; migrações em SQL puro (versionadas em `apps/api/migrations`).
- **Camadas iguais ao padrão Spartan** (route → manager → repository/service): a rota não acessa o banco.

## 2. Convenções

- Banco: `snake_case`, `TEXT`, `TIMESTAMPTZ`, `uuid_generate_v4()`, *soft delete* (`deleted_at`), sem FK
  (integridade validada na aplicação), índices parciais `WHERE deleted_at IS NULL`.
- API: JSON em `snake_case` (o backend converte na borda; o código TS é `camelCase`).
  Estilo RPC: `GET` para leitura, `POST` para mutação (`/events/create`, `/events/update?id=`, `/events/delete?id=`),
  IDs em query string, listas paginadas `POST /x/list` com `offset/limit`.
- Datas: UTC no banco/API; o front formata em `America/Sao_Paulo`.
- Testes: Vitest (API e web). TDD nas regras de negócio (vínculo de matrícula, permissões).

## 3. Modelo de dados (Fase 1)

| Tabela | Campos principais | Observação |
|---|---|---|
| `terms` | label (`2026/2`), period_number, starts_on, ends_on, is_current | Período letivo |
| `class_groups` | term_id, parent_id, code (`A1`), name, kind (`periodo`/`turma`/`subturma`) | Hierarquia Período → A/B → A1/A2/B1/B2 |
| `students` | codigo (único), nome, nome_normalizado, situacao, linked_user_id | Relatório importado |
| `student_groups` | student_id, group_id | Aluno ↔ turma/subturma |
| `users` | email, google_sub, name, avatar_url, role, student_id, last_login_at | Conta de acesso |
| `sessions` | user_id, token_hash, expires_at, user_agent | Sessões revogáveis |
| `access_requests` | email, google_sub, name, informed_codigo, status, reviewed_by | Login sem vínculo |
| `professors` | name | Só cadastro (sem acesso) |
| `rooms` | name, building, notes | Salas/locais |
| `disciplines` | term_id, code, name, short_name, color | Disciplinas do período |
| `discipline_professors` | discipline_id, professor_id, group_id (opcional) | Ex.: MED05 A → Priscila |
| `schedule_slots` | discipline_id, group_id, professor_id, room_id, weekday, start_time, end_time, kind, valid_from, valid_until | Grade fixa semanal |
| `events` | type, title, description, starts_at, ends_at, all_day, discipline_id, group_id, room_id, visibility, owner_user_id, created_by | Provas, eventos, avulsos e pessoais |
| `tasks` | title, description, due_at, discipline_id, group_id, created_by | Pendências |
| `task_completions` | task_id, user_id, completed_at | Check pessoal |
| `class_logs` | discipline_id, group_id, class_date, summary, created_by | "O que foi feito hoje" |
| `materials` | title, kind (`link`/`drive_file`/`drive_folder`), url, drive_file_id, discipline_id, class_log_id, event_id | Fase 2/3 |
| `comments` | target_type, target_id, user_id, body | Fase 2 |

Regra de visibilidade: um item com `group_id` aparece para quem pertence ao grupo **ou a qualquer ancestral/descendente**
(evento da Turma A aparece para A1 e A2; evento de A1 não aparece para A2). `group_id NULL` = todo o período.

## 4. API (Fase 1)

| Método | Rota | Quem |
|---|---|---|
| GET | `/health` | público |
| POST | `/auth/google` (body: `credential`) | público |
| POST | `/auth/claim` (body: `codigo`) | sessão "pendente de vínculo" |
| POST | `/auth/dev-login` (só `NODE_ENV=development`) | dev |
| GET | `/auth/me` · POST `/auth/logout` | logado |
| GET | `/groups` · `/disciplines` | aluno+ |
| GET | `/agenda?from=&to=` (grade expandida + eventos visíveis) | aluno+ |
| POST | `/events/create` · `/events/update?id=` · `/events/delete?id=` | líder/vice/admin (ou dono, se pessoal) |
| POST | `/tasks/list` · `/tasks/create` · `/tasks/complete?id=` | idem |
| POST | `/class-logs/list` · `/class-logs/create` | idem |
| POST | `/admin/students/import` · GET `/admin/access-requests` · POST `/admin/access-requests/review` · POST `/admin/users/role` | admin |

## 5. Telas (web)

1. **Entrar** — brasão, botão Google, mensagem clara se o e-mail não for `@unifacvest.edu.br`.
2. **Confirmar matrícula** — campo código, status do pedido.
3. **Hoje** — "Agora/Próxima aula", lista do dia, provas em 14 dias, tarefas pendentes.
4. **Agenda** — semana (padrão no desktop) / dia (padrão no celular) / mês; cor por disciplina; chip da subturma.
5. **Disciplinas** → detalhe (professores, grade, diário, tarefas, materiais).
6. **Turma** — A/B → subturmas → nomes.
7. **Publicar** (líder/vice/admin) — formulário único com tipo: evento, prova, tarefa, diário.
8. **Admin** — importar CSV, pedidos de acesso, papéis, conexão com o Drive.

Navegação: barra inferior no celular (Hoje · Agenda · Disciplinas · Turma · Mais); barra lateral no desktop.

## 6. Identidade visual (do brasão)

| Token | Valor | Uso |
|---|---|---|
| `--color-emerald-900` | `#0B3B30` | Cabeçalho, barra lateral |
| `--color-emerald-700` | `#0F5A48` | Primária (botões, links) |
| `--color-teal-500` | `#1F8A74` | Realces, foco |
| `--color-gold-500` | `#C9A227` | Detalhes, datas de prova, ícones ativos |
| `--color-gold-300` | `#E8CF7A` | Fundos de destaque |
| `--color-ivory` | `#FBF8EF` | Fundo da página |
| Títulos e texto | Fonte do aparelho (`system-ui`), títulos em negrito | Trocada em 08/12/2026: a serifada dos títulos parecia genérica; a do sistema parece app nativo e não precisa ser baixada |

## 7. Tarefas

| # | Tarefa | Fase |
|---|---|---|
| 1 | Monorepo (npm workspaces), Docker Postgres, `.env`, lint/format | 1 ✅ |
| 2 | Migração inicial SQL + schema Drizzle | 1 ✅ |
| 3 | Seeds: período, turmas/subturmas, disciplinas, professores | 1 ✅ |
| 4 | Importador do relatório (CSV) + vínculo aluno↔subturma | 1 ✅ |
| 5 | Auth Google + vínculo de matrícula + dev-login + sessões (TDD) | 1 ✅ |
| 6 | Esqueleto web: tema, layout responsivo, login, Hoje, Agenda | 1 ✅ |
| 7 | Grade fixa (`schedule_slots`) — horário de 23/11 carregado (39 horários), com teste de conflitos | 1 ✅ |
| 8 | Eventos, tarefas (check por aluno + progresso), diário por aula, página da disciplina — spec 0003 | 1 ✅ |
| 8b | Materiais por link (Drive reconhecido) em disciplina, aula e tarefa — spec 0003 | 2 ✅ |
| 7b | Grade editável (daqui em diante) + exceções por aula (cancelar, horário, sala, público) — spec 0002 | 1 ✅ |
| 7c | Grupos de trabalho por aula: exclusividade no banco, tempo real (SSE), recriar último grupo — spec 0002 | 1 ✅ |
| 9 | Painel admin: pedidos de acesso, papéis, desvincular, sessões, quem já entrou — spec 0003 | 1 ✅ |
| 10 | Comentários (aula, tarefa, evento; moderação; ao vivo na aula) + exportar agenda `.ics` (arquivo e link de assinatura) — spec 0004 | 2 ✅ |
| 11 | Integração Drive (OAuth admin, upload, proxy de download) — adiada: upload pequeno vai ao Supabase Storage (0009), livros por link do Drive | 3 (adiada) |
| 12 | PWA, notificações, revisão espaçada — specs 0012, 0013, 0016 | 4 ✅ |
| 13 | Deploy (front estático + API + Postgres gerenciado) — spec 0005; backup diário e CI — specs 0014, 0015 | ✅ |

## 8. Riscos

- **Conta Google Cloud**: se a Unifacvest não permitir criar projeto no domínio, usar conta pessoal com tela de consentimento
  "Externa" (escopos básicos não exigem verificação; manter `hd` checado no backend).
- **Horários mudam**: grade com `valid_from/valid_until` permite versionar sem apagar histórico.
- **Drive pessoal + service account** não funciona (service accounts não têm cota no Meu Drive) → usar OAuth do admin.
