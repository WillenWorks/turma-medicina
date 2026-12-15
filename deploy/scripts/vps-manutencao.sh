#!/bin/bash
# Manutenção da VPS para a turma. Chamado pelo workflow "VPS — manutenção" como root, a partir de uma cópia
# temporária da pasta deploy/ (com os segredos em $SEGREDOS, apagados ao final). Cada ação é idempotente.
#
# Ações:
#   diagnostico              só lê: versões, serviços, firewall, containers, certificados, backups
#   preparar-vps             usuário deploy, Docker, ufw, fail2ban, unattended-upgrades, nginx/certbot, restic/rclone
#   configurar-ambiente ENV  pastas, .env e db.env, vhost nginx + certificado, senha do dev, logrotate
#   configurar-backup        restic + rclone (Google Drive), timers diário e mensal (teste de restauração)
#   backup-agora | testar-restauracao
#   alunos-ficticios [ENV]   importa deploy/demo/alunos-ficticios.csv no dev (padrão) ou na plataforma (nunca na produção)
#   publicar-site            página de apresentação (deploy/site) em memorymed.cloud e www; não mexe nos vhosts turma-*
#   ativar-turma SLUG        plataforma: põe <slug>.plataforma.memorymed.cloud no vhost e no certificado (spec 0023)
#   endurecer-ssh            PermitRootLogin no + só chave. NÃO rodar antes de o portal deixar de usar root.
#
# NÃO faz: virada de DNS/produção, desligar o portal, mexer na configuração do portal.
set -euo pipefail

ACAO=${1:?ação}
ALVO=${2:-}
AQUI=$(cd "$(dirname "$0")/.." && pwd)        # .../deploy
SEGREDOS=${SEGREDOS:-$AQUI/../segredos}
BASE=/srv/turma-medicina
SSH_PORT=${VPS_SSH_PORT:-22}
log() { printf '\n==> %s\n' "$*"; }
die() { printf '✖ %s\n' "$*" >&2; exit 1; }
segredo() { [ -s "$SEGREDOS/$1" ] && cat "$SEGREDOS/$1"; }

dominio() { case "$1" in prod) echo t1.memorymed.cloud ;; dev) echo dev.memorymed.cloud ;; plataforma) echo plataforma.memorymed.cloud ;; *) die "ambiente inválido: $1" ;; esac; }
porta()   { case "$1" in prod) echo 3401 ;; dev) echo 3402 ;; plataforma) echo 3403 ;; esac; }

# Recarrega o nginx e confirma que os workers foram trocados. Em 13/12 o `systemctl reload nginx` desta VPS
# terminava sem erro mas não recarregava (workers de 11/12); o HUP no MainPID é o que o reload faria.
recarregar_nginx() {
  nginx -t
  local mp antes depois pidf
  mp=$(systemctl show -p MainPID --value nginx)
  [ -n "$mp" ] && [ "$mp" != 0 ] || die "nginx não está rodando pelo systemd"
  pidf=$(cat /run/nginx.pid 2>/dev/null || echo "?")
  [ "$pidf" = "$mp" ] || echo "  aviso: /run/nginx.pid ($pidf) difere do MainPID do systemd ($mp)"
  antes=$(pgrep -P "$mp" | sort | tr '\n' ' ')
  kill -HUP "$mp"
  local i
  for i in $(seq 1 10); do
    sleep 1
    depois=$(pgrep -P "$mp" | sort | tr '\n' ' ')
    [ -n "$depois" ] && [ "$depois" != "$antes" ] && { echo "  nginx recarregado (workers: $depois)"; return 0; }
  done
  die "o nginx não trocou os workers depois do HUP"
}

diagnostico() {
  log "Sistema"; . /etc/os-release; echo "$PRETTY_NAME · $(uname -r) · uptime $(uptime -p)"
  free -h | sed -n '1,2p'; df -h / | tail -1
  log "Serviços"
  for s in nginx docker fail2ban unattended-upgrades turma-backup.timer turma-restore-test.timer; do
    printf '  %-26s %s\n' "$s" "$(systemctl is-active "$s" 2>/dev/null || true)"
  done
  log "Firewall (ufw)"; ufw status 2>/dev/null | head -20 || echo "ufw ausente"
  log "SSH"; sshd -T 2>/dev/null | grep -Ei '^(port|permitrootlogin|passwordauthentication) ' || true
  log "Usuário deploy"; id deploy 2>/dev/null || echo "não existe"
  if [ -d /home/deploy ]; then
    ls -ld /home/deploy /home/deploy/.ssh /home/deploy/.ssh/authorized_keys 2>&1 | sed 's/^/  /'
    [ -s /home/deploy/.ssh/authorized_keys ] && ssh-keygen -lf /home/deploy/.ssh/authorized_keys 2>&1 | sed 's/^/  chave autorizada: /'
    passwd -S deploy 2>/dev/null | sed 's/^/  conta: /'
  fi
  log "Containers"; command -v docker >/dev/null && docker ps --format '  {{.Names}}  {{.Image}}  {{.Status}}' || echo "docker ausente"
  log "Portas escutando"; ss -ltnp | awk 'NR>1 {print "  " $4 "  " $6}' | sort -u
  log "Ambientes"
  for e in prod dev; do
    [ -d "$BASE/$e" ] || { echo "  $e: não configurado"; continue; }
    echo "  $e: $(cat "$BASE/$e/release.env" 2>/dev/null || echo 'sem deploy') · site → $(readlink "$BASE/$e/web/current" 2>/dev/null || echo '-')"
    p=$(porta $e); curl -fsS --max-time 3 "http://127.0.0.1:$p/health" >/dev/null 2>&1 && echo "    /health ok" || echo "    /health sem resposta"
  done
  log "nginx (arquivos, listen e server_name)"
  if command -v nginx >/dev/null; then
    nginx -T 2>/dev/null | grep -E '^# configuration file|^\s*(listen|server_name|include|return)\b' | grep -v 'mime.types\|fastcgi\|snippets/' | sed 's/^\s*/  /' | head -80
  fi
  log "nginx em execução"
  systemctl show -p MainPID -p ExecMainStartTimestamp nginx 2>/dev/null | sed 's/^/  /'
  ps -o pid,ppid,lstart,args -C nginx 2>/dev/null | sed 's/^/  /' | head -8
  for h in t1.memorymed.cloud dev.memorymed.cloud; do
    echo "  GET http://127.0.0.1/.well-known/acme-challenge/x  Host: $h"
    curl -sS -o /dev/null -D - --max-time 3 -H "Host: $h" http://127.0.0.1/.well-known/acme-challenge/x 2>&1 | grep -Ei '^(HTTP|location|server)' | sed 's/^/    /'
  done
  ls -ld /var/www/certbot /var/www/certbot/.well-known 2>&1 | sed 's/^/  /'
  echo "  /run/nginx.pid: $(cat /run/nginx.pid 2>/dev/null || echo ausente)"
  echo "  error.log (sinais, reload, emerg/alert/crit):"
  grep -hE 'signal|reconfigur|\[(emerg|alert|crit)\]' /var/log/nginx/error.log 2>/dev/null | tail -15 | cut -c1-220 | sed 's/^/    /' || echo '    (nada)'
  grep -E '^\s*(pid|user|worker_processes)\b' /etc/nginx/nginx.conf | sed 's/^/  nginx.conf: /' || true
  systemctl cat nginx 2>/dev/null | grep -E '^(ExecReload|ExecStart|PIDFile)=' | sed 's/^/  unit: /' || true
  log "Site antigo (Vercel) e site novo, vistos de fora"
  for u in https://turma-medicina.vercel.app/agenda https://turma-medicina.vercel.app/sw.js https://t1.memorymed.cloud/ https://t1.memorymed.cloud/api/health; do
    printf '  %-48s %s\n' "$u" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' --max-time 10 "$u")"
  done
  log "E-mail na produção (sem mostrar endereços)"
  if [ -f "$BASE/prod/.env" ]; then
    grep -q '^BREVO_API_KEY=.\+' "$BASE/prod/.env" && echo "  BREVO_API_KEY: preenchida" || echo "  BREVO_API_KEY: VAZIA"
    grep -q '^MAIL_FROM=.\+' "$BASE/prod/.env" && echo "  MAIL_FROM: preenchido" || echo "  MAIL_FROM: vazio"
    c=$(docker ps -q --filter name=turma-prod-api)
    if [ -n "$c" ]; then
      docker logs --since 24h "$c" > /tmp/turma-api.log 2>&1 || true
      echo "  pedidos de código por e-mail nas últimas 24 h (status: quantidade):"
      # O pino registra pedido e resposta em linhas separadas, ligadas pelo reqId.
      awk '/"url":"\/auth\/email\/request"/ { if (match($0, /"reqId":"[^"]*"/)) ids[substr($0, RSTART, RLENGTH)] = 1; next }
           /"statusCode":/ { if (match($0, /"reqId":"[^"]*"/) && (substr($0, RSTART, RLENGTH) in ids) && match($0, /"statusCode":[0-9]+/)) print substr($0, RSTART + 13, RLENGTH - 13) }' \
        /tmp/turma-api.log | sort | uniq -c | sed 's/^/    status /' || true
      echo "  falhas de envio (Brevo):"
      { grep -o 'Brevo [0-9]*: [^"\\]*' /tmp/turma-api.log || true; } | sed -E 's/[[:alnum:]._%+-]+@[[:alnum:].-]+/<e-mail>/g' | sort | uniq -c | head -5 | sed 's/^/    /'
      echo "  linhas de erro (level 50) nas últimas 24 h: $(grep -c '"level":50' /tmp/turma-api.log || true)"
      rm -f /tmp/turma-api.log
    fi
  fi
  log "Certificados"; command -v certbot >/dev/null && certbot certificates 2>/dev/null | grep -E 'Certificate Name|Expiry' || true
  log "Backups"
  systemctl list-timers 'turma-*' --no-pager 2>/dev/null || true
  journalctl -u turma-backup.service -n 3 --no-pager -o cat 2>/dev/null || true
  journalctl -u turma-restore-test.service -n 3 --no-pager -o cat 2>/dev/null || true
}

preparar_vps() {
  export DEBIAN_FRONTEND=noninteractive
  log "Pacotes"
  apt-get update -q
  # Só o que falta: o que já existe (nginx, certbot, Docker dos outros apps) não é trocado nem duplicado.
  local pacotes=(ca-certificates curl apache2-utils openssl)
  for p in ufw fail2ban unattended-upgrades restic rclone; do dpkg -s "$p" >/dev/null 2>&1 || pacotes+=("$p"); done
  command -v nginx >/dev/null || pacotes+=(nginx)
  command -v certbot >/dev/null || pacotes+=(certbot)
  if ! command -v docker >/dev/null; then
    # Pacotes do próprio Ubuntu: recebem as atualizações de segurança do unattended-upgrades.
    pacotes+=(docker.io docker-compose-v2)
  elif ! docker compose version >/dev/null 2>&1; then
    if dpkg -s docker-ce >/dev/null 2>&1; then pacotes+=(docker-compose-plugin); else pacotes+=(docker-compose-v2); fi
  fi
  echo "Instalando: ${pacotes[*]}"
  apt-get install -y -q --no-upgrade "${pacotes[@]}"
  systemctl enable --now docker nginx fail2ban

  log "Usuário deploy (sem senha, só a chave do GitHub Actions; grupo docker)"
  id deploy >/dev/null 2>&1 || useradd --create-home --shell /bin/bash deploy
  passwd -l deploy >/dev/null
  usermod -aG docker deploy
  install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
  if chave=$(segredo deploy_public_key); then
    printf 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding %s\n' "$chave" > /home/deploy/.ssh/authorized_keys
    chown deploy:deploy /home/deploy/.ssh/authorized_keys && chmod 600 /home/deploy/.ssh/authorized_keys
  else
    echo "! segredo VPS_DEPLOY_PUBLIC_KEY vazio: authorized_keys do deploy não foi gravado"
  fi
  install -d -m 755 -o deploy -g deploy "$BASE"
  install -d -m 755 /var/www/certbot /etc/nginx/snippets
  install -d -m 700 /var/backups/turma

  log "Firewall (ufw): SSH na porta $SSH_PORT, 80 e 443. O firewall do painel Hostinger continua valendo."
  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw allow "$SSH_PORT/tcp" >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw --force enable >/dev/null
  ufw status

  log "fail2ban (sshd)"
  ls /etc/fail2ban/jail.d/ 2>/dev/null | sed 's/^/  já existe: /'
  cat > /etc/fail2ban/jail.d/turma-sshd.local <<JAIL
[sshd]
enabled = true
port = $SSH_PORT
maxretry = 5
findtime = 10m
bantime = 1h
JAIL
  systemctl restart fail2ban

  log "Atualizações automáticas só de segurança (sem reinício automático: o portal roda fora do Docker)"
  cat > /etc/apt/apt.conf.d/20auto-upgrades <<'APT'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
APT
  cat > /etc/apt/apt.conf.d/52turma-unattended <<'APT'
Unattended-Upgrade::Automatic-Reboot "false";
Unattended-Upgrade::Remove-Unused-Dependencies "true";
APT
  systemctl enable --now unattended-upgrades

  log "Recarregar o nginx quando o certbot renovar"
  install -d /etc/letsencrypt/renewal-hooks/deploy
  # HUP direto no processo principal: nesta VPS o `systemctl reload nginx` não recarrega (ver recarregar_nginx).
  printf '#!/bin/sh\nnginx -t -q && kill -HUP "$(systemctl show -p MainPID --value nginx)"\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
  chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
  cp "$AQUI/nginx/logrotate-turma" /etc/logrotate.d/turma-nginx
  diagnostico
}

configurar_ambiente() {
  local env=$1 dom port dir
  dom=$(dominio "$env"); port=$(porta "$env"); dir=$BASE/$env
  id deploy >/dev/null 2>&1 || die "rode antes acao=preparar-vps"

  log "Pastas e arquivos do Compose em $dir"
  install -d -m 755 -o deploy -g deploy "$dir" "$dir/web" "$dir/web/releases" "$dir/demo"
  install -d -m 700 -o deploy -g deploy "$dir/backups"
  cp -r "$AQUI/compose.yml" "$AQUI/dc" "$AQUI/db-init" "$AQUI/scripts" "$dir/"
  [ "$env" != prod ] && cp "$AQUI/demo/alunos-ficticios.csv" "$dir/demo/"
  if [ ! -e "$dir/web/current" ]; then
    install -d -m 755 "$dir/web/releases/aguardando"
    printf '<!doctype html><meta charset="utf-8"><title>Em preparação</title><p>Site em preparação.</p>\n' > "$dir/web/releases/aguardando/index.html"
    ln -sfn releases/aguardando "$dir/web/current"
  fi

  log ".env da API (segredo API_ENV do GitHub Environment)"
  if conteudo=$(segredo api_env); then
    printf '%s\n' "$conteudo" > "$dir/.env"
  elif [ ! -f "$dir/.env" ]; then
    die "segredo API_ENV vazio e $dir/.env não existe"
  fi
  # API_ENV_EXTRA (opcional): linhas CHAVE=valor que substituem as do API_ENV (ex.: BREVO_API_KEY da plataforma),
  # para trocar uma variável sem regravar o API_ENV inteiro.
  if extra=$(segredo api_env_extra); then
    while IFS= read -r linha; do
      case "$linha" in ''|'#'*) continue ;; esac
      chave=${linha%%=*}
      printf '%s' "$chave" | grep -Eq '^[A-Z][A-Z0-9_]*$' || die "API_ENV_EXTRA: linha inválida"
      grep -v "^$chave=" "$dir/.env" > "$dir/.env.novo" || true
      printf '%s\n' "$linha" >> "$dir/.env.novo"
      mv "$dir/.env.novo" "$dir/.env"
      echo "  $chave substituída (API_ENV_EXTRA)"
    done <<< "$extra"
  fi
  if [ "$env" != prod ] && grep -q '^ADMIN_EMAILS=.*,' "$dir/.env"; then echo "! dev: confira se ADMIN_EMAILS tem só quem testa"; fi

  log "db.env (senhas geradas aqui na primeira vez; ficam só na VPS e no backup cifrado)"
  if [ ! -f "$dir/db.env" ]; then
    printf 'POSTGRES_PASSWORD=%s\nTURMA_OWNER_PASSWORD=%s\nTURMA_API_PASSWORD=%s\nAPI_PORT=%s\n' \
      "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" "$port" > "$dir/db.env"
  fi
  chown -R deploy:deploy "$dir"
  chmod 600 "$dir/.env" "$dir/db.env"

  log "Certificado TLS de $dom"
  cp "$AQUI/nginx/turma-seguranca.conf" /etc/nginx/snippets/turma-seguranca.conf
  local site=/etc/nginx/sites-available/turma-$env.conf
  if [ ! -f "/etc/letsencrypt/live/$dom/fullchain.pem" ]; then
    # Só o desafio do Let's Encrypt na porta 80 até existir o certificado.
    cat > "$site" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $dom;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 503; }
}
NGINX
    ln -sfn "$site" "/etc/nginx/sites-enabled/turma-$env.conf"
    recarregar_nginx
    # O reload é assíncrono: confere que o nginx já responde o desafio para este domínio antes de chamar o certbot.
    mkdir -p /var/www/certbot/.well-known/acme-challenge
    echo ok > /var/www/certbot/.well-known/acme-challenge/turma-teste
    local i pronto=nao
    for i in $(seq 1 15); do
      if curl -fsS --max-time 3 -H "Host: $dom" http://127.0.0.1/.well-known/acme-challenge/turma-teste 2>/dev/null | grep -q ok; then
        pronto=sim; break
      fi
      sleep 1
    done
    rm -f /var/www/certbot/.well-known/acme-challenge/turma-teste
    [ "$pronto" = sim ] || die "o nginx não está servindo o desafio do certbot para $dom"
    local email=${CERTBOT_EMAIL:-}
    if [ -n "$email" ]; then reg=(--email "$email"); else reg=(--register-unsafely-without-email); fi
    certbot certonly --webroot -w /var/www/certbot -d "$dom" --non-interactive --agree-tos "${reg[@]}"
  fi

  if [ "$env" = dev ]; then
    log "Senha do nginx no $env (segredos DEV_BASIC_AUTH_USER / DEV_BASIC_AUTH_PASSWORD, a mesma do dev)"
    local u p
    u=$(segredo dev_basic_user) || die "segredo DEV_BASIC_AUTH_USER vazio"
    p=$(segredo dev_basic_password) || die "segredo DEV_BASIC_AUTH_PASSWORD vazio"
    printf '%s\n' "$p" | htpasswd -i -c -B /etc/nginx/turma-dev.htpasswd "$u" 2>/dev/null
    chown root:www-data /etc/nginx/turma-dev.htpasswd && chmod 640 /etc/nginx/turma-dev.htpasswd
  fi

  log "Vhost do nginx"
  SERVER_NAMES=$(nomes_servidor "$env") "$AQUI/scripts/render-nginx.sh" "$env" "$dom" "$port" "$AQUI/nginx/turma-site.conf.template" > "$site"
  ln -sfn "$site" "/etc/nginx/sites-enabled/turma-$env.conf"
  recarregar_nginx
  echo "Pronto: https://$dom (o site aparece no próximo deploy do branch $(case "$env" in prod) echo main ;; *) echo "$env" ;; esac))"
}

# Domínio do ambiente + turmas ativadas na plataforma (uma por linha em $BASE/<env>/turmas.txt).
nomes_servidor() {
  local env=$1 dom; dom=$(dominio "$env")
  printf '%s' "$dom"
  [ -f "$BASE/$env/turmas.txt" ] && sed "s/\$/.$dom/" "$BASE/$env/turmas.txt" | tr '\n' ' ' | sed 's/^/ /; s/ $//'
  return 0
}

# Turma aprovada na plataforma (spec 0023): o DNS curinga *.plataforma.memorymed.cloud já aponta para a VPS;
# falta o nome no vhost e no certificado (HTTP-01, grátis; o certificado da plataforma é expandido).
ativar_turma() {
  local env=plataforma slug=$1 dom port dir site nome
  [[ "$slug" =~ ^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$ ]] || die "slug inválido: $slug"
  dom=$(dominio "$env"); port=$(porta "$env"); dir=$BASE/$env; site=/etc/nginx/sites-available/turma-$env.conf
  [ -f "$dir/.env" ] || die "plataforma não configurada"
  nome="$slug.$dom"
  getent ahostsv4 "$nome" >/dev/null || die "o DNS de $nome não resolve (falta o registro curinga *.$dom)"
  log "Vhost com $nome"
  touch "$dir/turmas.txt"
  grep -qx "$slug" "$dir/turmas.txt" || echo "$slug" >> "$dir/turmas.txt"
  chown deploy:deploy "$dir/turmas.txt"
  SERVER_NAMES=$(nomes_servidor "$env") "$AQUI/scripts/render-nginx.sh" "$env" "$dom" "$port" "$AQUI/nginx/turma-site.conf.template" > "$site"
  recarregar_nginx
  log "Certificado de $dom com as turmas"
  local args=() n email=${CERTBOT_EMAIL:-} reg
  for n in $(nomes_servidor "$env"); do args+=(-d "$n"); done
  if [ -n "$email" ]; then reg=(--email "$email"); else reg=(--register-unsafely-without-email); fi
  certbot certonly --webroot -w /var/www/certbot --cert-name "$dom" --expand "${args[@]}" --non-interactive --agree-tos "${reg[@]}"
  recarregar_nginx
  printf '  %s → http %s\n' "$nome" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$nome:443:127.0.0.1" "https://$nome/")"
  echo "Pronto: https://$nome"
}

publicar_site() {
  local dom=memorymed.cloud raiz=/var/www/memorymed-site site=/etc/nginx/sites-available/memorymed-site.conf
  local ip_vps n ip
  ip_vps=$(curl -4 -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
  for n in "$dom" "www.$dom"; do
    ip=$(getent ahostsv4 "$n" | awk 'NR==1{print $1}')
    [ "$ip" = "$ip_vps" ] || die "o DNS de $n aponta para ${ip:-nada}, não para esta VPS ($ip_vps). Troque o registro antes."
  done

  log "Arquivos do site"
  local rel; rel=$raiz/releases/$(date -u +%Y%m%d%H%M%S)
  install -d -m 755 "$raiz/releases" "$rel"
  cp -r "$AQUI/site/." "$rel/"
  chmod -R a+rX "$rel"
  ln -sfn "$rel" "$raiz/current.novo" && mv -T "$raiz/current.novo" "$raiz/current"
  ls -1dt "$raiz"/releases/* | tail -n +6 | xargs -r rm -rf

  cp "$AQUI/nginx/turma-seguranca.conf" /etc/nginx/snippets/turma-seguranca.conf
  if [ ! -f "/etc/letsencrypt/live/$dom/fullchain.pem" ]; then
    log "Certificado TLS de $dom e www.$dom"
    cat > "$site" <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $dom www.$dom;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 503; }
}
NGINX
    ln -sfn "$site" /etc/nginx/sites-enabled/memorymed-site.conf
    recarregar_nginx
    local email=${CERTBOT_EMAIL:-} reg
    if [ -n "$email" ]; then reg=(--email "$email"); else reg=(--register-unsafely-without-email); fi
    certbot certonly --webroot -w /var/www/certbot --cert-name "$dom" -d "$dom" -d "www.$dom" --non-interactive --agree-tos "${reg[@]}"
  fi

  log "Vhost de $dom"
  cp "$AQUI/nginx/memorymed-site.conf" "$site"
  ln -sfn "$site" /etc/nginx/sites-enabled/memorymed-site.conf
  recarregar_nginx
  for n in "$dom" "www.$dom" t1.memorymed.cloud plataforma.memorymed.cloud; do
    printf '  %-28s https %s\n' "$n" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 --resolve "$n:443:127.0.0.1" "https://$n/")"
  done
  echo "Pronto: https://$dom"
}

configurar_backup() {
  log "restic + rclone (Google Drive)"
  install -d -m 700 /root/.config/turma-backup /var/backups/turma
  segredo restic_password > /root/.config/turma-backup/restic-pass || die "segredo RESTIC_PASSWORD vazio"
  segredo rclone_conf > /root/.config/turma-backup/rclone.conf || die "segredo RCLONE_CONF vazio"
  chmod 600 /root/.config/turma-backup/*
  local remote=${RCLONE_REMOTE:-gdrive}
  grep -q "^\[$remote\]" /root/.config/turma-backup/rclone.conf || die "RCLONE_CONF não tem o remote [$remote]"
  cat > /etc/turma-backup.env <<ENV
RESTIC_REPOSITORY=rclone:$remote:memorymed-backups/turma-medicina
RESTIC_PASSWORD_FILE=/root/.config/turma-backup/restic-pass
RCLONE_CONFIG=/root/.config/turma-backup/rclone.conf
ENV
  chmod 600 /etc/turma-backup.env
  install -m 750 "$AQUI/backup/turma-backup.sh" /usr/local/sbin/turma-backup
  install -m 750 "$AQUI/backup/turma-restore-test.sh" /usr/local/sbin/turma-restore-test
  cp "$AQUI"/systemd/turma-*.service "$AQUI"/systemd/turma-*.timer /etc/systemd/system/
  set -a; . /etc/turma-backup.env; set +a
  restic cat config >/dev/null 2>&1 || restic init
  systemctl daemon-reload
  systemctl enable --now turma-backup.timer turma-restore-test.timer
  systemctl list-timers 'turma-*' --no-pager
}

endurecer_ssh() {
  [ "${CONFIRMO_PORTAL_SEM_ROOT:-}" = "sim" ] || die "Confirme que o deploy do portal já não usa root (input confirmacao=sim)."
  [ -s /home/deploy/.ssh/authorized_keys ] || die "o deploy ainda não tem chave: não vou fechar o root"
  cat > /etc/ssh/sshd_config.d/10-turma-endurecer.conf <<'SSHD'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
SSHD
  sshd -t && systemctl reload ssh
  sshd -T | grep -Ei '^(permitrootlogin|passwordauthentication) '
}

case "$ACAO" in
  diagnostico) diagnostico ;;
  preparar-vps) preparar_vps ;;
  configurar-ambiente) configurar_ambiente "${ALVO:?informe o ambiente (prod ou dev)}" ;;
  configurar-backup) configurar_backup ;;
  backup-agora)
    ok=0; systemctl start turma-backup.service || ok=$?
    journalctl -u turma-backup.service -n 15 --no-pager -o cat --since '-30min'; exit $ok ;;
  testar-restauracao)
    ok=0; systemctl start turma-restore-test.service || ok=$?
    journalctl -u turma-restore-test.service -n 40 --no-pager -o cat --since '-30min'; exit $ok ;;
  importar-alunos)
    # Lista real de alunos (LGPD): vem do segredo ALUNOS_CSV, fica só durante a importação e é apagada no fim.
    cd "$BASE/prod" || die "prod não configurado"
    arq=$(mktemp -p "$BASE/prod" alunos.XXXXXX.csv)
    trap 'rm -f "$arq"' EXIT
    segredo alunos_csv > "$arq" || die "segredo ALUNOS_CSV vazio (Environment production)"
    chown deploy:deploy "$arq"; chmod 600 "$arq"
    echo "  linhas no CSV (sem o cabeçalho): $(( $(grep -c . "$arq") - 1 ))"
    sudo -u deploy ./dc run --rm -v "$arq:/import/alunos.csv:ro" migrate node apps/api/dist/import-students.js /import/alunos.csv ;;
  alunos-ficticios)
    alvo=${ALVO:-dev}; [ "$alvo" != prod ] || die "alunos fictícios nunca na produção"
    cd "$BASE/$alvo" || die "$alvo não configurado"
    sudo -u deploy ./dc run --rm -v "$BASE/$alvo/demo:/demo:ro" migrate node apps/api/dist/import-students.js /demo/alunos-ficticios.csv ;;
  publicar-site) publicar_site ;;
  ativar-turma) ativar_turma "${CONFIRMO_PORTAL_SEM_ROOT:?informe o slug da turma em confirmacao}" ;;
  endurecer-ssh) endurecer_ssh ;;
  reiniciar-nginx)
    # Só quando o reload não basta (ex.: mudou a chave de uma zona limit_req). Derruba as conexões por ~1 s em todos os sites.
    nginx -t
    systemctl restart nginx
    sleep 2
    systemctl is-active nginx
    for h in anaheimhub.com api.patanet.app.br app.patanet.app.br t1.memorymed.cloud dev.memorymed.cloud plataforma.memorymed.cloud memorymed.cloud; do
      printf '  %-22s http %s\n' "$h" "$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 -H "Host: $h" http://127.0.0.1/)"
    done ;;
  *) die "ação desconhecida: $ACAO" ;;
esac
