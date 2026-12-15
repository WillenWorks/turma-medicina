# 0025 — Convite por link (turma sem e-mail institucional)

> Só na branch `plataforma`. Status: **pronto (15/12/2026)**.

## Problema
O login aceita só o domínio do e-mail da turma (`cohorts.email_domain`). Turma sem e-mail institucional, ou com gente
de fora do domínio (transferidos, intercâmbio), não tinha como entrar.

## Regra
- O **admin da turma** (quem pediu a turma no cadastro vira admin; a migração 0025 promove os pedidos já aprovados) cria
  links em *Montar a turma → Convites*: rótulo, validade (1–60 dias, padrão 14) e máximo de pessoas (padrão 200).
  O token aparece uma vez; no banco fica só o hash (`cohort_invites`, tabela da turma com RLS).
- Quem abre `https://<turma>/?convite=<token>` pode entrar com **qualquer e-mail** (código por e-mail, Google ou modo
  demonstração). O convite só libera o domínio: a pessoa ainda confirma a matrícula (precisa estar na lista importada)
  ou vira pedido de acesso que o admin aprova.
- Conta que entrou por convite continua entrando sem o link (código, senha, Google).
- Convite de outra turma não vale (RLS); cancelado, expirado ou esgotado é recusado com mensagem clara.
- Cada entrada com o convite conta um uso.

## Fora
Pessoa em mais de uma turma (o e-mail continua único no banco inteiro); QR code (o link basta: qualquer leitor de QR
abre um link).

## Testes
- `test/invite-rules.test.ts`; `test/integration/invites.int.test.ts` (só admin cria; sem convite recusa e-mail de fora;
  convite de outra turma recusado; com convite entra e volta a entrar sem; cancelado recusa).
