# 0014 — Backup automático do banco

> Status: **implementado em 08/12/2026** (pendências técnicas, item 1) · Depende de: 0005

## Problema
O plano gratuito do Supabase não restaura backups. Se uma tabela for apagada por engano, ou o projeto for perdido,
perdemos agenda, tarefas, diário, avisos e preferências da turma.

## Solução
Workflow do GitHub Actions (`.github/workflows/backup.yml`):

- **Quando:** todo dia às 06:00 UTC (03:00 em Brasília) e manualmente (botão "Run workflow").
- **Como:** `pg_dump` (cliente Postgres 17, via imagem Docker) do schema `public`, formato custom (comprimido),
  conectando pelo pooler de sessão IPv4 com o usuário **`turma_backup`** (só leitura, `BYPASSRLS` para enxergar
  as linhas com RLS ligado; senha criada localmente e enviada ao Supabase só como hash SCRAM).
- **Criptografia:** o repositório é público → o arquivo é cifrado com `gpg --symmetric` (AES-256) antes de sair
  do runner. A senha (`BACKUP_PASSPHRASE`) fica só nos segredos do GitHub e numa cópia com o admin.
- **Onde fica:** artefato do Actions. Diário guardado por 30 dias; o de domingo, por 90 dias.
- **Conferência:** o workflow falha (e o GitHub manda e-mail) se o dump estiver vazio ou sem as tabelas principais.
- **Restauração:** `npm run backup:restore -- <arquivo.dump.gpg>` restaura no banco **local** (Docker) para
  conferir ou recuperar dados; passo a passo para produção em `docs/backup.md`.

## Banco
- Migração `0016_backup_role_grants.sql`: se o papel `turma_backup` existir, recebe `USAGE` no schema e `SELECT`
  em todas as tabelas (inclusive as futuras, via `ALTER DEFAULT PRIVILEGES`). Localmente nada acontece.

## Fora do escopo
- Arquivos do Storage (materiais enviados): hoje 0 arquivos; podem ser reenviados. Reavaliar se crescer.
- Restauração automática em produção (é decisão humana, com o passo a passo).

## Riscos
- O GitHub desliga workflows agendados após 60 dias sem atividade no repositório público → o e-mail de aviso
  chega ao admin; basta reativar em Actions. Anotado no REGISTRO.

## Testes
- Rodar o workflow manualmente, baixar o artefato, decifrar e restaurar no Docker local; comparar contagens de
  linhas com a produção.

## Notas de implementação (08/12/2026)
- Papel `turma_backup` criado no Supabase pelo conector (LOGIN, BYPASSRLS, `default_transaction_read_only`,
  limite de 2 conexões; senha só como hash SCRAM). Conferido: lê `users`, não insere.
- 1º backup manual: 108 KB, 203 itens. Restaurado localmente com as **mesmas contagens da produção**
  (3 usuários, 51 alunos, 3 eventos, 3 tarefas, 13 avisos) e a busca sem acentos funcionando.
- O dump usa `extensions.uuid_generate_v4()` (schema de extensões do Supabase) e traz `CREATE SCHEMA public`:
  a restauração cria as extensões antes e pula essa linha. Restaura num Postgres 17 próprio (o pg_restore 17
  emite `SET transaction_timeout`, que o Postgres 16 do desenvolvimento não conhece).
