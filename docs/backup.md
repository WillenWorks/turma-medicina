# Backup do banco (spec 0014)

**O que acontece sozinho:** todo dia às 03:00 (Brasília) o GitHub Actions faz uma cópia completa do banco
(schema `public`), **cifrada**, e guarda em *Actions → Backup do banco → (execução) → Artifacts*.
As cópias diárias ficam 30 dias; as de domingo, 90 dias. Se der erro, o GitHub manda e-mail.

**Senha dos backups:** segredo `BACKUP_PASSPHRASE` no GitHub (não dá para ler de volta) e uma cópia com o admin
(gerenciador de senhas). **Sem ela os backups não abrem.** No computador do admin, uma cópia fica em
`data/private/backup-passphrase` (pasta nunca versionada).

**Usuário do banco:** `turma_backup` (só leitura). A conexão está no segredo `BACKUP_DATABASE_URL`.

## Fazer um backup agora
GitHub → *Actions* → *Backup do banco* → *Run workflow*. Ou: `gh workflow run backup.yml -R WillenWorks/turma-medicina`.

## Conferir / recuperar dados (no computador, sem mexer em produção)
```bash
npm run backup:restore -w @turma/api                 # baixa o mais recente e restaura
npm run backup:restore -w @turma/api -- caminho.gpg  # ou um arquivo específico
```
Sobe um Postgres 17 descartável (contêiner `turma-restore`, porta **5461**, mesma versão do Supabase), cria as
extensões nos mesmos schemas (`extensions.uuid-ossp`, `unaccent`), restaura e mostra as contagens. Não toca no
banco de desenvolvimento. Dali dá para copiar só o que se perdeu (ex.: exportar as linhas de uma tabela como
`INSERT` e rodar no SQL editor do Supabase). Ao terminar: `docker rm -f turma-restore`.

## Desastre total (projeto Supabase perdido)
1. Criar projeto novo no Supabase, o usuário `turma_api` (ver REGISTRO §5) e as extensões (`unaccent`).
2. Restaurar o dump com `pg_restore --no-owner --role=turma_api --dbname=<URL do pooler, usuário turma_api>`
   a partir de uma máquina fora da rede do admin (a rede bloqueia as portas do Postgres) — por exemplo, um
   workflow manual no GitHub Actions.
3. Atualizar `DATABASE_URL` no Render e o segredo `BACKUP_DATABASE_URL` (novo `turma_backup`).

## Cuidados
- O GitHub **desliga workflows agendados após 60 dias sem atividade** no repositório público. Chega um e-mail;
  basta reativar em *Actions*.
- Arquivos enviados em Materiais (Storage) **não** entram neste backup.
