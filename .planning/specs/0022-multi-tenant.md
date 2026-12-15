# 0022 — Multi-tenant: organizações e turmas (MemoryMed)

> Status: **fase 2a pronta (15/12/2026)** — schema, migração 0021 e regras puras. Fases 2b–2d pendentes.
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
| **2b** | Contexto da turma por requisição: subdomínio (`cohortSlugFromHost`) → `cohorts` → `request.cohort`; o usuário só entra na turma dele; todo repositório filtra e grava `cohort_id`; depois disso **tirar o DEFAULT** (esquecer o `cohort_id` passa a dar erro, não vazar para a turma 1) | pendente |
| **2c** | Teste de isolamento ponta a ponta: duas turmas com os mesmos nomes/matrículas; cada rota de leitura e de escrita, logada na turma A, não enxerga nem altera nada da turma B | pendente |
| **2d** | Defesa em profundidade: políticas RLS com `current_setting('app.cohort_id')` e um papel da API sem `BYPASSRLS` | avaliar depois da 2b |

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

## Testes
- `test/tenant-rules.test.ts`: slug (formato, reservados, sugestão a partir do nome), turma pelo endereço, classificação.
- `test/integration/schema.int.test.ts`: toda tabela classificada; `cohort_id` NOT NULL e indexado em toda tabela da
  turma (e em nenhuma global); turma 1 dona do seed; matrícula/período/professor únicos só dentro da turma.

## Fora (por enquanto)
Pessoa em mais de uma turma; cadastro self-service (passo 3 do plano); cobrança (passo 5); domínio próprio por turma.
