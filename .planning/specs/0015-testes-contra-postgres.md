# 0015 — Testes de integração contra Postgres e CI

> Status: **implementado em 08/12/2026** (pendências técnicas, item 2)

## Problema
Os testes cobriam só regras puras (`lib/`). As consultas SQL (repositórios), as migrações e o espelho
`schema.ts` eram conferidos à mão, de ponta a ponta — fácil quebrar algo sem perceber.

## Solução
- `npm run test:int` (raiz ou `-w @turma/api`): Vitest com `vitest.integration.config.ts`.
  O *global setup* cria o banco **`turma_medicina_test`** do zero (recusa nomes que não terminem em `_test`),
  aplica **todas** as migrações e o seed; cada arquivo usa o container real da API (`createContainer`).
- Refatoração sem mudança de comportamento: `runMigrations()` (`src/db/migrations.ts`) e `seedDatabase()`
  (`src/db/seeding.ts`) importáveis; `migrate.ts`/`seed.ts` continuam iguais para o deploy.
- O que é testado (`test/integration/*.int.test.ts`):
  - migrações do zero; **RLS em toda tabela**; **`schema.ts` espelha o banco** (tabelas e colunas);
  - avisos por pessoa (e-mail na hora / resumo / não, recorte por turma, autor não recebe, sem "Enviar por e-mail");
  - lembrete sai uma vez só; resumo das 20:00 leva os "no resumo" e não repete no dia;
  - tarefas: concluir por pessoa, permissão por turma, apagar/desfazer e prazo de 10 min, histórico;
  - aparelhos de push (troca de conta, não remover o de outra pessoa, contagem de falhas);
  - busca sem acentos (unaccent) e preferências parciais.
- **CI** (`.github/workflows/ci.yml`) a cada push/PR: tipos, testes de regras, testes contra Postgres 17
  (serviço do Actions, mesma versão do Supabase) e build.

## Como rodar no computador
`npm run db:up` e depois `npm run test:int`. Usa o Postgres do Docker (porta 5460); outro banco pode ser
indicado em `TEST_DATABASE_URL` (sempre terminando em `_test`).
