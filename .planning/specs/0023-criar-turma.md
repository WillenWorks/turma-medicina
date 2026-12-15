# 0023 — Criar turma (cadastro self-service, passo 3 do plano MemoryMed)

> Só na branch `plataforma` (o t1 fica isolado, decisão #46). Status: **spec (15/12/2026)**.
> Restrições: nada que gere custo; não afetar t1/dev; dados fictícios no ambiente plataforma.memorymed.cloud.

## Problema
Hoje uma turma nova só nasce por SQL (organização + turma + período + subturmas) e o líder só ganha papel por e-mail
no `.env`. Para os 5 pilotos o líder precisa pedir a turma sozinho, e a turma precisa nascer pronta para uso.

## Fluxo (piloto: pedido + aprovação do dono da plataforma)
1. **Pedido** — página pública `/criar-turma` no endereço da plataforma (não no endereço de uma turma). O líder informa:
   nome, e-mail institucional, instituição, curso, nome da turma, endereço desejado (slug sugerido por `slugify`,
   conferido por `validateSlug` + disponibilidade), período atual (ex.: 2027/1, início) e subturmas (ex.: A, B; A1, A2…).
   O domínio do e-mail da turma é o domínio do e-mail do líder, salvo e-mail pessoal (gmail etc.) → turma sem domínio
   institucional fica para depois (fora do piloto).
2. **Confirmação do e-mail** — código de 6 dígitos (mesma regra do login: `email_login_codes`, 10 min, 5 tentativas,
   limite por IP/e-mail). Sem e-mail confirmado o pedido não existe.
3. **Fila** — pedido em `cohort_requests` (tabela global, status `pending`/`approved`/`rejected`), com aviso ao dono da
   plataforma (e-mail/push dos admins da plataforma; no ambiente de testes só no log).
4. **Aprovação** — `PLATFORM_ADMIN_EMAILS` (`.env`) vê a fila em `/plataforma/pedidos` e aprova ou recusa (motivo).
   Aprovar cria, numa transação: organização (`kind=turma`, `status=pilot`), turma (`status=pilot`, `email_domain`,
   `settings.display_name`, `settings.lider_emails=[e-mail do líder]`), período atual e subturmas. Nada de seed
   Unifacvest: disciplinas, grade e alunos o líder cadastra pelo site (telas que já existem + importação, próxima spec).
5. **Endereço** — a turma fica em `<slug>.<TENANT_BASE_DOMAIN>`. Sem certificado curinga (exige DNS-01 e token de DNS na
   VPS): a ação `ativar-turma` do workflow de manutenção (slug) emite o certificado HTTP-01 e cria o vhost; o DNS usa um
   registro curinga `*.<domínio base>` (grátis). No ambiente de testes `TENANT_BASE_DOMAIN=plataforma.memorymed.cloud`
   → turmas em `<slug>.plataforma.memorymed.cloud`, sem tocar no domínio que um dia será da produção.
6. **Primeiro acesso** — o líder recebe o endereço por e-mail e entra pelo código; o papel `lider` vem do
   `settings.lider_emails` da turma (spec 0022, configuração por turma).

## Regras (puras, `lib/cohort-request-rules.ts`)
- Slug: `validateSlug` + não usado por turma nem por pedido pendente; reservado/ocupado devolve sugestão (`-2`, `-3`).
- E-mail: formato válido; domínio pessoal conhecido (gmail, hotmail, outlook, yahoo, icloud, bol, uol) → recusa no piloto.
- Subturmas: 1–12 códigos `^[A-Z0-9]{1,4}$`, sem repetição; hierarquia por prefixo (A1 é filha de A se A existir).
- Período: rótulo `^\d{4}/[12]$`, início em data válida.
- Um pedido pendente por e-mail; a mesma pessoa não pede outra turma enquanto houver um pendente.

## Dados
- `cohort_requests` (GLOBAL_TABLES, política `global_access`; só a API acessa): `email`, `name`, `institution`, `course`,
  `cohort_name`, `slug`, `term_label`, `term_starts_on`, `groups JSONB`, `status`, `decided_by`, `decided_at`,
  `reject_reason`, `cohort_id` (após aprovar), timestamps, soft delete; único parcial por `slug` e por `email` pendentes.

## Fora
Pagamento; turma sem e-mail institucional (convite por link/QR); importação de grade/alunos pelo navegador (próxima spec);
marca própria (cor/brasão); pessoa em mais de uma turma.

## Testes
- Unitários das regras acima.
- Integração: pedido → código → fila; aprovar cria org+turma+período+subturmas na turma nova (RLS: nada cai na turma
  padrão); líder entra no endereço da turma nova e é `lider`; recusa não cria nada; slug ocupado/reservado.
