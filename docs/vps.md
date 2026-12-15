# VPS — operação da turma (spec 0020)

Hospedagem própria na VPS Hostinger (Campinas/BR, `189.24.18.58`), no padrão de todos os apps da VPS:
um projeto Docker Compose por ambiente, Postgres próprio, nginx do host na borda, imagem montada no GitHub.

| Ambiente | Endereço | Branch | Pasta na VPS | API local |
|---|---|---|---|---|
| Produção | https://t1.memorymed.cloud | `main` | `/srv/turma-medicina/prod` | `127.0.0.1:3401` |
| Homologação | https://dev.memorymed.cloud (com senha) | `dev` | `/srv/turma-medicina/dev` | `127.0.0.1:3402` |
| Plataforma (multi-tenant, testes) | https://plataforma.memorymed.cloud (acesso geral AdminMed) | `plataforma` | `/srv/turma-medicina/plataforma` | `127.0.0.1:3403` |

**Homologação e plataforma só têm dados fictícios**. A plataforma publica por disparo manual (*Actions → Deploy*, ambiente
`plataforma`): o disparo automático (`workflow_run`) só lê o `deploy.yml` do `main`, que não conhece a plataforma.

**Turmas da plataforma (spec 0023).** No `API_ENV` do Environment `plataforma`: `TENANT_BASE_DOMAIN=plataforma.memorymed.cloud`,
`COHORT_SIGNUP_ENABLED=true` e `PLATFORM_ADMIN_EMAILS` (quem aprova). O líder pede a turma em
`https://plataforma.memorymed.cloud/criar-turma`; quem aprova vê a fila em *Mais → Pedidos de turma*. Depois de aprovar,
rodar *VPS — manutenção* (ref `plataforma`) com `acao=ativar-turma`, `ambiente=plataforma` e `confirmacao=<slug>`: põe
`<slug>.plataforma.memorymed.cloud` no vhost e expande o certificado (HTTP-01, sem custo). O DNS é o registro curinga
`*.plataforma.memorymed.cloud` → VPS. As turmas ativadas ficam em `/srv/turma-medicina/plataforma/turmas.txt`.

**Acesso geral da plataforma (15/12/2026, pedido do Willen).** Sem senha no nginx: o site pede o usuário
`GENERAL_ACCESS_LOGIN` (AdminMed) e a senha geral, definida no primeiro acesso com o código
`GENERAL_ACCESS_SETUP_TOKEN` (no `API_ENV`). Essa conta é admin da turma padrão e aprova os pedidos de turma; nenhum
e-mail pessoal ou institucional é admin. O t1 e o dev não mudam (o dev segue com a senha do nginx).

Para trocar só uma variável (ex.: `BREVO_API_KEY` e `MAIL_FROM` da plataforma) sem regravar o `API_ENV`, use o segredo opcional
`API_ENV_EXTRA` do Environment (linhas `CHAVE=valor`) e rode `configurar-ambiente`.
 (`deploy/demo/alunos-ficticios.csv`). Nunca restaurar dados reais no dev.

## Fluxo
1. Branch de trabalho → PR para `dev`. A **CI** roda em todo PR (tipos, testes, Postgres 18, build, `npm audit`,
   gitleaks, Trivy).
2. Merge em `dev` → CI verde → **Deploy** monta a imagem, publica no GHCR e troca o dev.
3. PR `dev` → `main` → CI verde → **Deploy** troca a produção (Environment `production`).

O deploy (`deploy/scripts/deploy.sh`, usuário `deploy`) faz: baixa a imagem → separa o build do site em
`web/releases/<sha>` → backup rápido do banco (`backups/pre-deploy-*.dump`, 5 últimos) → migrações + seed →
API nova → `/health` → aponta `web/current` para o build novo. Se `/health` falhar, volta sozinho para a
imagem anterior (o site nem chega a trocar). **Migrações não são desfeitas**: são sempre para a frente.

## Primeira configuração (uma vez)
Nada disso gera custo. Em *Settings → Secrets and variables → Actions* do repositório:

1. Chaves SSH (no seu computador): `ssh-keygen -t ed25519 -f turma-deploy -C deploy@turma` (sem senha).
   - `VPS_DEPLOY_SSH_KEY` = conteúdo de `turma-deploy` · `VPS_DEPLOY_PUBLIC_KEY` = conteúdo de `turma-deploy.pub`
   - `VPS_ROOT_SSH_KEY` = uma chave privada que entra como root (pode ser a mesma que o deploy do portal usa)
   - `VPS_HOST` = `189.24.18.58` · `VPS_KNOWN_HOSTS` = saída de `ssh-keyscan -p 22 189.24.18.58`
2. Variáveis: `CERTBOT_EMAIL` (avisos do Let's Encrypt), `VPS_SSH_PORT` = `22`.
3. Environments `dev` e `production`, cada um com o segredo **`API_ENV`** = conteúdo do `.env` da API
   (modelo em `deploy/env.example`; `SESSION_SECRET` diferente em cada um; em produção, as **mesmas chaves VAPID
   do Render**, senão os celulares inscritos param de receber push). Em `production`, se quiser, marque
   *Required reviewers* para aprovar cada deploy.
4. Senha do dev: segredos `DEV_BASIC_AUTH_USER` e `DEV_BASIC_AUTH_PASSWORD`.
5. Backup no Google Drive (grátis): no seu computador, `rclone config` → novo remote **`gdrive`** do tipo
   *drive* (escopo `drive.file`) → copie o conteúdo de `rclone config file` para o segredo **`RCLONE_CONF`**.
   Gere uma senha longa para **`RESTIC_PASSWORD`** e guarde no gerenciador de senhas (sem ela o backup não abre).
6. *Actions → VPS — manutenção*, nesta ordem: `preparar-vps` → `configurar-ambiente` (dev) →
   `configurar-ambiente` (prod) → `configurar-backup`.
7. Crie a variável **`VPS_DEPLOY_ENABLED=true`** e rode *Actions → Deploy* (manual) para prod. O dev só é publicado depois de criar
   **`VPS_DEV_DEPLOY_ENABLED=true`** (faça isso só após `configurar-ambiente → dev`); antes, push em `dev` só monta a imagem.
8. Dev: `VPS — manutenção` → `alunos-ficticios`. Para entrar no dev sem e-mail, o `API_ENV` do Environment `dev`
   tem `DEMO_LOGIN_ENABLED=true`: a tela de entrada mostra "Ambiente de testes" (nome de um aluno fictício, ex.:
   "Ana Ficticia Souza", e-mail qualquer `@unifacvest.edu.br`; e-mails em `ADMIN_EMAILS` entram como admin).
   A API se recusa a subir com essa variável em `t1.memorymed.cloud`.
9. Proteção de branch em `dev` e `main` (*Settings → Branches*): exigir PR e os checks da CI.

> O workflow **Deploy** só dispara sozinho depois que estiver no branch padrão (`main`): é uma regra do
> `workflow_run` do GitHub. Antes disso, use o disparo manual.

## Migração do Supabase (ensaio e virada)
Segredos no Environment `production`: `SUPABASE_DB_URL` (pooler de sessão; o usuário `turma_backup` do backup
antigo serve — precisa ler tudo), `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` (para copiar os arquivos de
Materiais). Depois *VPS — manutenção* → `migrar-do-supabase` (marque *substituir* para repetir o ensaio).
O script para a API da VPS, restaura como `turma_owner`, confere as contagens **tabela a tabela** (falha se
qualquer uma divergir), aplica migrações pendentes, copia os arquivos e sobe a API.

**Virada feita em 13/12/2026, começando do zero** (decisão do Willen: sem trazer dados do Supabase). O t1 recebeu as
migrações, o seed e a lista de alunos (código, nome e turma, lidos uma vez do Supabase e importados pela ação
`importar-alunos`, com o segredo `ALUNOS_CSV` apagado logo depois). O Vercel só redireciona (301) para o t1 e serve um
`sw.js` que apaga o app antigo instalado nos celulares. Pendências: backup diário (`RCLONE_CONF` → `configurar-backup`;
por enquanto só o backup semanal da Hostinger), ambiente dev, desligar Render, Supabase e o `backup.yml` antigo.

## Backup e restauração
- **Diário 03:30 (Brasília)**, `turma-backup.timer` (root): `pg_dump` do schema public + contagens por tabela +
  `.env`/`db.env`/vhosts + arquivos de Materiais → **restic** (cifrado) → Google Drive
  (`memorymed-backups/turma-medicina`). Retenção 7 diários, 4 semanais, 6 mensais.
- **Teste de restauração** todo dia 2 (`turma-restore-test.timer`) e sob demanda (`testar-restauracao`): baixa o
  último backup, restaura num Postgres descartável sem rede e compara as contagens. Falha = tabela essencial diferente.
- **Desastre:** na VPS, como root: `set -a; . /etc/turma-backup.env; set +a; restic restore latest --tag turma --target /tmp/r`;
  depois, como deploy: `SUBSTITUIR=sim ARQUIVO_DUMP=/tmp/r/var/backups/turma/stage/turma-prod.dump
  ARQUIVO_CONTAGENS=/tmp/r/var/backups/turma/stage/contagens.txt /srv/turma-medicina/prod/scripts/restaurar-producao.sh`.
  Arquivos: `docker run --rm -i -v turma-prod_uploads:/u postgres:18-alpine tar -C /u -xf - < /tmp/r/.../uploads.tar`.
- O workflow antigo `backup.yml` (Supabase → artefato do GitHub) continua até o Supabase ser desligado.

## Comandos na VPS (como deploy)
```bash
cd /srv/turma-medicina/prod
./dc ps                     # estado
./dc logs -f --tail 100 api # logs da API
./scripts/rollback.sh prod  # volta para a versão anterior (imagem + site; banco não volta)
./dc exec db psql -U postgres -d turma_medicina   # SQL (só pela VPS; o Postgres não tem porta aberta)
```
Não há porta do Postgres aberta, nem em 127.0.0.1: para SQL, entre por SSH e use o `./dc exec` acima.
Como `postgres` (superusuário) você vê todas as turmas. Para ver como a API vê uma turma:
`SET ROLE turma_rls; SELECT set_config('app.cohort_id', '<id da turma>', false);`.

## Multi-tenant (spec 0022)
Cada dado tem `cohort_id`; a API assume o papel `turma_rls` (sem BYPASSRLS, criado por `db-init/02-papel-rls.sql`, que o
`deploy.sh` roda a cada deploy) e só enxerga a turma do endereço (`t1.memorymed.cloud` → turma `t1`; `dev` e IP → turma
padrão `t1`). Sem o papel, a API nova não sobe e o deploy volta sozinho. Depois de uma restauração (`restaurar-producao.sh`),
rode um deploy para reaplicar as permissões do papel.

## Segurança (resumo)
- Firewall da Hostinger (22/80/443/ICMP) + `ufw` com as mesmas portas. Docker só publica em `127.0.0.1`.
- SSH: o deploy entra só com chave, sem encaminhamento de portas. **Login root continua ligado** porque o portal
  gundam faz deploy como root; `endurecer-ssh` só depois de migrar o portal para outro usuário.
- `fail2ban` no SSH; atualizações de segurança automáticas **sem reinício automático** (o portal roda com PM2 fora
  do Docker — ligar o reinício só depois de confirmar que ele volta sozinho).
- Segredos: GitHub (fonte da verdade) → `/srv/turma-medicina/<env>/.env` e `db.env` (600, dono deploy); senhas do
  banco geradas na VPS e guardadas no backup cifrado.

## Armadilhas
- `docker compose` direto não acha as variáveis: use sempre `./dc` (carrega `db.env` e `release.env`).
- Postgres 18 guarda os dados em `/var/lib/postgresql/18/docker` (o volume monta `/var/lib/postgresql`).
- O usuário do dump do Supabase precisa de `BYPASSRLS` (as tabelas têm RLS sem políticas); o `turma_backup` já usa isso.
- `deploy.yml` só dispara por `workflow_run` quando está no `main`.

## Página de apresentação (memorymed.cloud)
Site estático em `deploy/site/` (HTML e CSS puros, sem JavaScript, sem cookies), servido pelo nginx do host em
`/var/www/memorymed-site/current` (5 últimas versões em `releases/`). Vhost em `deploy/nginx/memorymed-site.conf`
(`www` redireciona para a raiz). Não toca nos vhosts `turma-*`: o t1, o dev e a plataforma não mudam.
- **Antes da primeira vez:** o registro A `@` de `memorymed.cloud` (hoje no servidor de parking da Hostinger) precisa
  apontar para a VPS; o `www` já é CNAME da raiz. A ação recusa publicar se o DNS não apontar para a VPS.
- **Publicar ou atualizar:** *VPS — manutenção* → `publicar-site` (qualquer ambiente; o campo é ignorado), disparado
  pela branch que tem a versão desejada. Na primeira vez, emite o certificado de `memorymed.cloud` e `www`.
- Fotos em `deploy/site/fotos` (Unsplash License, crédito no rodapé). Mais orientações de conteúdo e marketing em `docs/memorymed-site.md`.
