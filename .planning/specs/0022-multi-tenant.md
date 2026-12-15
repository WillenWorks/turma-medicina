# 0022 — Multi-tenant: organizações e turmas (MemoryMed)

> Status: **fases 2a e 2b prontas (15/12/2026)** — schema (0021), isolamento por RLS (0022), turma pelo subdomínio.
> Pendente: configuração por turma (hoje no `.env`), cadastro de turmas (passo 3 do plano).
> Plano do produto: <https://claude.ai/artifact/FkAPcnSnFeHBuTXS1c5tbo> (passo 2, aprovado pelo Willen em 15/12/2026).
> Restrições: não afetar o t1 (`main`); nada que gere custo; migração da produção planejada, **não executada**.

## Problema
O site atende uma turma só: matrícula, período e professor são únicos no banco inteiro e nenhuma consulta sabe de
qual turma é o dado. Para o MemoryMed atender outras turmas (outras faculdades, atléticas, centros acadêmicos), cada
dado precisa pertencer a uma turma e nenhuma turma pode ver o dado de outra.

## Modelo
- **`organizations`**: quem contrata (uma turma avulsa, uma entidade ou uma instituição). `slug`, `kind`
  (`turma` | `entidade` | `instituicao`), `status` (`active` | `pilot` | `suspended` | `archived`).
- **`cohorts`** (turma): pertence a uma organização. `slug` = subdomínio (`<slug>.memorymed.cloud`), `course`,
  `email_domain` (domínio aceito no login; hoje `unifacvest.edu.br` vem do `.env`), `timezone`, `status`, `settings`.
- **`cohort_id` em todo dado da turma** (29 tabelas, lista em `lib/tenant-rules.ts → TENANT_TABLES`), NOT NULL e
  indexado. Tabelas **globais** (sem `cohort_id`): `organizations`, `cohorts` e o que é da conta da pessoa (sessões,
  senha, códigos de login, bloqueios, aparelhos de push, aceite do termo).
- Únicos por turma: `students(cohort_id, codigo)`, `terms(cohort_id, label)`, `professors(cohort_id, name)`.
  `users.email` continua único no banco inteiro (uma conta = uma pessoa = uma turma, por enquanto).
- **Turma 1** = UUID fixo `00000000-0000-4000-8000-000000000001`, slug `t1`. A migração cria a organização e a turma 1
  e todos os dados existentes passam a ser dela.

## Fases
| Fase | O quê | Estado |
|---|---|---|
| **2a** | Tabelas `organizations`/`cohorts`, `cohort_id` com DEFAULT = turma 1 (a API atual continua funcionando sem mudar uma linha), únicos por turma, RLS ligado, testes que obrigam toda tabela nova a ser classificada | ✅ 15/12 |
| **2b** | Turma por requisição + isolamento no banco (abaixo) | ✅ 15/12 |
| **2c** | Teste de isolamento: duas turmas, leitura/escrita cruzada bloqueada, sessão só vale no endereço da turma | ✅ 15/12 (`tenant.int.test.ts`; a suíte inteira de integração roda com RLS ligado) |
| **2d** | Configuração por turma (domínio do e-mail, papéis, remetente) e scripts (seed, importar alunos) com `--turma` | pendente |

### Como o isolamento funciona (2b)
- **Turma da requisição** (`plugins/cohort.ts`, antes da sessão): `<slug>.memorymed.cloud` → turma; `dev`, localhost e IP →
  `DEFAULT_COHORT_SLUG` (t1). Turma inexistente ou suspensa → 404. O resto da requisição roda num `AsyncLocalStorage`
  com a turma (`lib/tenant-context.ts`).
- **Banco** (`db/client.ts → TenantPool`): a cada conexão emprestada grava `app.cohort_id` (vazio sem contexto) e, na
  primeira vez, assume o papel `turma_rls` (sem `BYPASSRLS`). Migração 0022: política `cohort_isolation` (lê e grava só
  `cohort_id = app.cohort_id`) em toda tabela da turma; `global_access` nas globais; o DEFAULT de `cohort_id` vem do
  contexto (sem contexto cai na turma 1 — só seed/scripts como dono do schema, que não passa por RLS).
  Esquecer a turma numa consulta não vaza: sem contexto a API não vê nada e não grava nada.
- **Sessão**: conta de outra turma não vale no endereço (com RLS a conta nem aparece; o plugin confere de novo).
- **Rotinas** (avisos, push, lembretes, resumo, mural, limpeza de arquivos): uma rodada por turma ativa/piloto
  (`db/tenant.ts → eachCohort`).
- **Papel `turma_rls`**: `deploy/db-init/02-papel-rls.sql` (idempotente) roda na criação do volume e a cada deploy,
  como `postgres`, depois das migrações. A API em produção **não sobe** sem ele (`DB_RLS_ROLE` no `compose.yml`;
  `off` desliga de propósito) → o deploy volta sozinho para a versão anterior.
- **Volta segura**: a API anterior entra como `turma_api` (BYPASSRLS) e não assume o papel, então funciona com o
  banco novo (ensaiado).

Configuração por turma que hoje está no `.env` (`ALLOWED_EMAIL_DOMAIN`, `ADMIN_EMAILS`/`LIDER_EMAILS`/`VICE_LIDER_EMAILS`,
`MAIL_FROM`) passa para `cohorts` na 2b; o `.env` fica como padrão da turma 1.

## Migração do t1 (planejada, NÃO executada)
A 0021 só acrescenta (tabelas novas, colunas com DEFAULT constante — instantâneo no Postgres 11+, sem reescrever
tabela — e troca de 3 índices únicos por versões mais permissivas). Nenhuma linha muda de valor. Ela vai para o t1
pelo fluxo normal quando o Willen abrir o PR `dev` → `main`:

1. Antes: conferir que o dev rodou a 0021 sem erro e que o site do dev funciona igual.
2. O `deploy.sh` já faz `pre-deploy-*.dump` antes das migrações e volta a imagem se o `/health` falhar.
3. Conferência depois (na VPS, `./dc exec db psql ...`): contagem por tabela igual à de antes;
   `SELECT count(*) FROM students WHERE cohort_id <> '00000000-0000-4000-8000-000000000001'` = 0.
4. Volta: migrações não são desfeitas. Se algo der errado, a API anterior funciona com o banco novo (ela ignora as
   colunas novas, e os DEFAULTs preenchem as inserções). Restaurar o dump só em último caso.

**Ensaio (15/12, Docker local):** banco no estado do `dev` (migrações 0001–0020 + seed + 16 alunos fictícios) →
0021 aplicada → contagens de 12 tabelas iguais antes e depois; 0 linhas fora da turma 1; seed e importação de alunos
rodam de novo sem erro.

**Ensaio da 2b (15/12, Docker local, Postgres 18 com os papéis da VPS):** banco no estado do `dev` (0001–0021 + seed +
alunos fictícios) → 0022 → `02-papel-rls.sql` → API nova em modo produção como `turma_api` + `turma_rls`: `/health`,
entrar pelo modo demonstração, criar senha, agenda e tarefas funcionam; gravação cai na turma 1; endereço de turma
inexistente dá 404. API anterior no mesmo banco: funciona (volta segura). API nova sem papel ou com papel inexistente:
não sobe.

## Testes
- `test/tenant-rules.test.ts`: slug (formato, reservados, sugestão a partir do nome), turma pelo endereço, classificação.
- `test/integration/tenant.int.test.ts`: leitura e escrita cruzadas bloqueadas (erro 42501), sem contexto nada aparece,
  sessão só no endereço da turma, dev/IP na turma padrão, turma inexistente 404.
- `test/integration/schema.int.test.ts`: toda tabela classificada; `cohort_id` NOT NULL e indexado em toda tabela da
  turma (e em nenhuma global); turma 1 dona do seed; matrícula/período/professor únicos só dentro da turma.

## Fora (por enquanto)
Pessoa em mais de uma turma; cadastro self-service (passo 3 do plano); cobrança (passo 5); domínio próprio por turma.
