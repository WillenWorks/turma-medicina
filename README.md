# Medicina Unifacvest 2026–2032 — agenda da turma

Site responsivo (celular primeiro) com a agenda das aulas por turma/subturma, provas, eventos,
compromissos pessoais de estudo e a organização das turmas. Acesso só com e-mail `@unifacvest.edu.br`.

- **No ar:** https://turma-medicina.vercel.app
- **Retomar o projeto:** [`docs/REGISTRO-DO-PROJETO.md`](docs/REGISTRO-DO-PROJETO.md) — escopo, arquitetura, decisões, operação e pendências
- Specs: [`.planning/specs/`](.planning/specs/) (0001–0006) · Plano: [`.planning/plans/0001-arquitetura-e-mvp.md`](.planning/plans/0001-arquitetura-e-mvp.md)

## Estrutura

| Pasta | O quê |
|---|---|
| `apps/web` | Frontend React 19 + Vite + Tailwind v4 (porta 5173) |
| `apps/api` | Backend Fastify 5 + Drizzle (porta 3333); `migrations/` em SQL |
| `packages/shared` | Papéis, tipos, datas/fuso e esquemas de validação usados pelos dois |
| `data/private/` | Relatório de alunos em CSV — **fora do git (LGPD)** |

## Rodar localmente

Pré-requisitos: Node 22+ e Docker Desktop.

```bash
npm install
cp .env.example .env          # depois gere um SESSION_SECRET (comando dentro do arquivo)
npm run db:up                 # Postgres 16 em 127.0.0.1:5460
npm run db:migrate            # cria as tabelas
npm run db:seed               # período 2026/2, turmas A/B, subturmas, disciplinas e professores
npm run import:alunos         # importa data/private/alunos.csv
npm run dev:api               # terminal 1 → http://localhost:3333/health
npm run dev:web               # terminal 2 → http://localhost:5173
```

Sem o Google configurado, a tela de login mostra o **modo desenvolvimento**: digite um e-mail
`@unifacvest.edu.br` e o nome como apareceria no Google (ex.: "Ana Arruda"). Isso testa o vínculo com o relatório.

Papéis são definidos por e-mail no `.env`: `ADMIN_EMAILS`, `LIDER_EMAILS`, `VICE_LIDER_EMAILS` (separados por vírgula).
Valem no próximo login de cada pessoa, inclusive para quem já entrou antes.

## Reorganizar a agenda

Pelo site (admin, líder e vice):
- **Mais → Grade semanal**: criar, editar ou remover aulas *a partir de uma data* (as semanas anteriores ficam como estavam).
- **Agenda → abrir a aula → Editar esta aula**: vale só para aquela data — cancelar, mudar horário/sala,
  ou mudar quem participa (ex.: hoje A e B juntas).

O `npm run db:seed` carrega a grade de 23/11 (`apps/api/src/db/seed-schedule.ts`) **só na primeira vez**;
depois a grade é mantida pelo site.

## Grupos de trabalho

Em cada aula, qualquer aluno monta o próprio grupo com quem participa daquela aula. Um aluno fica em no máximo
um grupo por aula (garantido pelo banco, mesmo com cliques simultâneos) e a tela atualiza ao vivo (Server-Sent Events).
"Recriar aqui" traz de volta o último grupo da mesma disciplina. Detalhes: `.planning/specs/0002-grade-editavel-e-grupos.md`.

## Configurar o login Google

1. Acesse <https://console.cloud.google.com/> → crie um projeto (ex.: "Medicina Turma").
   Se conseguir criar com a conta `@unifacvest.edu.br`, escolha tipo de usuário **Interno**: só o domínio entra.
2. **APIs e serviços → Tela de consentimento OAuth**: nome do app, e-mail de suporte, escopos `openid email profile`.
3. **Credenciais → Criar credenciais → ID do cliente OAuth → Aplicativo da Web**
   - Origens JavaScript autorizadas: `http://localhost:5173`
4. Copie o ID do cliente para `GOOGLE_CLIENT_ID` **e** `VITE_GOOGLE_CLIENT_ID` no `.env` e reinicie os dois servidores.

O backend confere a assinatura do token, `email_verified` e o claim `hd = unifacvest.edu.br`
(um Gmail pessoal com o mesmo e-mail **não** passa).

## Como o acesso é liberado

1. Login Google com e-mail institucional.
2. Se o nome do Google (completo, ou primeiro + último nome) identifica **um único** aluno do relatório → acesso liberado.
3. Se não → o aluno informa o **código de matrícula**; se o código existe, está livre e o nome confere → liberado.
4. Caso contrário vira **pedido de acesso** para o admin revisar.

## Atualizar o relatório de alunos

Gere um CSV com as colunas `codigo,nome,turma,subturma,semestre,situacao` (ex.: `15726,WILLEN LEOLATTO CARNEIRO,A,A1,2026/2,CURSANDO`)
e rode `npm run import:alunos -- caminho/arquivo.csv`. A importação é idempotente (atualiza pelo código).

## Testes e qualidade

```bash
npm test            # Vitest (api + web)
npm run typecheck
npm run build
```

## Deploy de teste (planos gratuitos)

| Peça | Serviço | Configuração |
|---|---|---|
| Banco | Supabase | `DATABASE_URL` (connection string, porta 5432) + `DATABASE_SSL=true` |
| API | Render (web service) | build `npm ci --include=dev && npm run build -w @turma/api` · start `npm run start -w @turma/api` (roda as migrações e sobe) |
| Site | Vercel | Root Directory `apps/web` (há `vercel.json` na raiz e em `apps/web`); `/api/*` é repassado ao Render, então o cookie de sessão fica no domínio do site |

Variáveis da API no Render: `NODE_ENV=production`, `HOST=0.0.0.0`, `DATABASE_URL`, `DATABASE_SSL=true`, `SESSION_SECRET`,
`WEB_ORIGIN` e `PUBLIC_API_URL` (`https://<site>.vercel.app` e `https://<site>.vercel.app/api`), `ADMIN_EMAILS`, `LIDER_EMAILS`,
`VICE_LIDER_EMAILS`, `BREVO_API_KEY`, `MAIL_FROM`. No Vercel nenhuma variável é necessária.

**E-mail:** API HTTPS do Brevo (`BREVO_API_KEY`). O Render gratuito bloqueia portas SMTP, então SMTP só serve localmente.

**Dados dos alunos em produção:** `npm run students:sql -w @turma/api` gera `data/private/alunos.sql` (fora do git) para
executar no SQL editor do Supabase. O CSV nunca vai para o GitHub.

Limitações do plano gratuito: a API dorme após 15 min sem uso (o 1º acesso leva ~50 s) e o Supabase pausa após 7 dias parado —
um monitor (UptimeRobot) chamando `/health` a cada 5 min evita os dois. Detalhes e armadilhas: `docs/REGISTRO-DO-PROJETO.md`.
