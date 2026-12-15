# CLAUDE.md — turma-medicina

Site da turma de Medicina Unifacvest 2026–2032 (agenda, tarefas, grupos, avisos). Responder **em português**.

**Antes de qualquer coisa, leia `docs/REGISTRO-DO-PROJETO.md`** — escopo, arquitetura, todas as decisões com o porquê,
infraestrutura, operação, armadilhas e pendências. Specs em `.planning/specs/` (0001–0022), plano em `.planning/plans/`.

## Comandos
```bash
npm run db:up && npm run db:migrate && npm run db:seed && npm run import:alunos   # banco local (Docker, porta 5460)
npm run dev:api        # :3333 (código de login aparece no terminal)
npm run dev:web        # :5173 (tem "modo desenvolvimento")
npm test               # Vitest api + web (regras)
npm run test:int       # testes contra Postgres (banco turma_medicina_test no Docker)
npm run typecheck && npm run build
```

## Regras do projeto
- Fluxo: spec em `.planning/specs/` → testes primeiro (regras puras em `apps/api/src/lib/`) → implementação → teste de ponta a ponta → commit.
- Camadas: `routes/` → `managers/` → `repositories/` | `services/`. Rota não acessa banco.
- Banco: TEXT, TIMESTAMPTZ (UTC), `uuid_generate_v4()`, soft delete, **sem FK**, índices parciais, **RLS em toda tabela nova**.
  Migração SQL em `apps/api/migrations/` é a fonte da verdade; espelhar em `apps/api/src/db/schema.ts`.
- **Multi-tenant (spec 0022)**: tabela nova entra em `lib/tenant-rules.ts` (`TENANT_TABLES` com `cohort_id` NOT NULL +
  índice + DEFAULT do contexto + política `cohort_isolation`, como na 0022; ou `GLOBAL_TABLES` com política `global_access`).
  A API roda com RLS (papel `turma_rls`): rotina em segundo plano precisa de `eachCohort`; os testes de integração já rodam assim.
- API: JSON snake_case, estilo RPC (GET lê, POST muda, IDs em query string), listas `POST /x/list` com offset/limit.
- Permissões: `canPublish` (admin, líder, vice) para publicar/moderar; escopo de turma via `lib/scope-rules.ts`.
- Mudou o que o aluno vê ou uma regra (prazos, quem vê o quê, dados)? Atualizar a Central de ajuda (`apps/web/src/help/content.ts`)
  e, se tocar em dados pessoais, o aviso de privacidade (`PrivacyPage.tsx`, nova `TERMS_VERSION` se mudar o termo).
- **Nunca** versionar `.env*` nem `data/private/` (dados pessoais dos alunos — LGPD).
- Deploy (desde 13/12/2026, spec 0020, `docs/vps.md`): PR → `dev` → `main`; CI verde publica na VPS
  (`t1.memorymed.cloud` = produção; `dev.memorymed.cloud` = homologação com dados fictícios e modo demonstração). Vercel só redireciona o domínio antigo
  para o t1 (`vercel.json` + `apps/web/vercel-redirect/sw.js`); Render e Supabase não são mais usados.
  Infra da VPS em `deploy/` + `Dockerfile`; nunca restaurar dados reais no dev.
- Commits terminam com `Co-Authored-By: Claude …` conforme instrução do ambiente.

## Armadilhas rápidas
- A rede do admin bloqueia as portas do Postgres: operar o Supabase pelo SQL editor/conector, não por `psql` local.
- Vercel usa Root Directory `apps/web` → existem dois `vercel.json` (raiz e `apps/web`); manter os dois iguais nos rewrites.
- Render free bloqueia SMTP → e-mail só pela API HTTPS do Brevo (`BREVO_API_KEY`).
- Seed não recria a grade se ela já existir (edições da grade são feitas pelo site).
