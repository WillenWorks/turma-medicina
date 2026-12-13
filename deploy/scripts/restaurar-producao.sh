#!/bin/sh
# Restaura o banco de PRODUÇÃO da VPS e confere as contagens tabela a tabela. Duas origens:
#   1. Supabase (ensaio e virada da migração): SUPABASE_DB_URL = pooler de sessão com um usuário que leia tudo
#      (o turma_backup do backup diário serve). Com SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, copia também os
#      arquivos de Materiais do Storage para o volume da API.
#   2. Backup da VPS (desastre): ARQUIVO_DUMP=/caminho/turma-prod.dump e, se houver, ARQUIVO_CONTAGENS=contagens.txt
#      (os dois vêm do restic: restic restore latest --tag turma --target /tmp/r).
# SUBSTITUIR=sim é obrigatório se o banco da VPS já tiver usuários (faz backup, apaga e restaura de novo).
# Roda na VPS como deploy (workflow "VPS — manutenção" → migrar-do-supabase) ou à mão.
#
# Nunca roda no dev: homologação só tem dados fictícios (LGPD).
set -eu
[ -n "${SUPABASE_DB_URL:-}" ] || [ -n "${ARQUIVO_DUMP:-}" ] || { echo "✖ defina SUPABASE_DB_URL ou ARQUIVO_DUMP" >&2; exit 2; }
BASE=/srv/turma-medicina/prod
cd "$BASE"
log() { printf '==> %s\n' "$*"; }
die() { printf '✖ %s\n' "$*" >&2; exit 1; }
[ -f release.env ] || die "faça antes um deploy da produção (precisa da imagem e do banco criado)"
. ./release.env
export IMAGE_REF
umask 077
WORK=$(mktemp -d /tmp/migracao.XXXXXX)
trap 'rm -rf "$WORK"' EXIT
PG=postgres:18-alpine

# Conta as linhas de todas as tabelas do schema public (mesma consulta na origem e no destino).
COUNT_SQL="SELECT table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1"
psql_db() { ./dc exec -T db psql -q -U postgres -d turma_medicina -v ON_ERROR_STOP=1 -At "$@"; }

./dc up -d --wait db >/dev/null
existing=$(psql_db -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
users=0
[ "$existing" -gt 0 ] && users=$(psql_db -c "SELECT CASE WHEN to_regclass('public.users') IS NULL THEN 0 ELSE (SELECT count(*) FROM users) END")
if [ "$users" -gt 0 ] && [ "${SUBSTITUIR:-}" != sim ]; then
  die "o banco da VPS já tem $users usuários. Para apagar e restaurar de novo, rode com SUBSTITUIR=sim"
fi

if [ -n "${ARQUIVO_DUMP:-}" ]; then
  log "Usando o dump $ARQUIVO_DUMP"
  cp "$ARQUIVO_DUMP" "$WORK/supabase.dump"
  if [ -n "${ARQUIVO_CONTAGENS:-}" ]; then cp "$ARQUIVO_CONTAGENS" "$WORK/origem.txt"; else : > "$WORK/origem.txt"; fi
else
  log "Dump do Supabase (schema public)"
  docker run --rm -e PGURL="$SUPABASE_DB_URL" -v "$WORK:/out" $PG \
    sh -c 'pg_dump "$PGURL" --schema=public --format=custom --no-owner --no-privileges --file=/out/supabase.dump'
  docker run --rm -e PGURL="$SUPABASE_DB_URL" -e COUNT_SQL="$COUNT_SQL" $PG \
    sh -c 'psql "$PGURL" -v ON_ERROR_STOP=1 -At -c "$COUNT_SQL"' > "$WORK/origem.txt"
fi
log "Dump: $(du -h "$WORK/supabase.dump" | cut -f1)"

log "Parando a API de produção durante a troca"
./dc stop api >/dev/null 2>&1 || true

if [ "$existing" -gt 0 ]; then
  log "Backup do banco atual da VPS e limpeza do schema public"
  mkdir -p backups && chmod 700 backups
  ./dc exec -T db pg_dump -U postgres -d turma_medicina --format=custom > "backups/antes-da-migracao-$(date -u +%Y%m%dT%H%M%SZ).dump"
  psql_db <<'SQL'
SET client_min_messages = warning;
DROP SCHEMA public CASCADE;
CREATE SCHEMA public AUTHORIZATION turma_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO turma_api;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
SQL
fi

log "Restaurando como turma_owner"
./dc exec -T db sh -c 'cat > /tmp/supabase.dump' < "$WORK/supabase.dump"
# O dump traz "CREATE SCHEMA public", que já existe: sai da lista. Extensões já estão no lugar (db-init).
./dc exec -T db sh -c 'pg_restore -l /tmp/supabase.dump | grep -v " SCHEMA - public " > /tmp/lista \
  && PGPASSWORD="$TURMA_OWNER_PASSWORD" pg_restore -h 127.0.0.1 -U turma_owner -d turma_medicina --no-owner --no-privileges --exit-on-error -L /tmp/lista /tmp/supabase.dump; \
  s=$?; rm -f /tmp/supabase.dump /tmp/lista; exit $s'

log "Permissões da API (turma_api)"
psql_db <<'SQL'
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO turma_api;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO turma_api;
SQL

log "Conferindo contagens"
psql_db -c "$COUNT_SQL" > "$WORK/destino.txt"
if [ ! -s "$WORK/origem.txt" ]; then
  log "Sem contagens de origem para comparar. Restaurado:"
  sed 's/|/: /' "$WORK/destino.txt" | sed 's/^/    /'
elif diff -u "$WORK/origem.txt" "$WORK/destino.txt"; then
  log "Contagens iguais em $(wc -l < "$WORK/destino.txt") tabelas:"
  sed 's/|/: /' "$WORK/destino.txt" | sed 's/^/    /'
else
  die "contagens diferentes (acima). A API continua parada; rode de novo ou investigue."
fi

log "Migrações pendentes (se o código estiver à frente do Supabase)"
./dc run --rm migrate

if [ -n "${SUPABASE_URL:-}" ] && [ -n "${SUPABASE_SERVICE_ROLE_KEY:-}" ]; then
  log "Copiando os arquivos de Materiais do Supabase Storage"
  ./dc run --rm --no-deps -e SUPABASE_URL -e SUPABASE_SERVICE_ROLE_KEY -e LOCAL_UPLOAD_DIR=/data/uploads \
    -v "turma-prod_uploads:/data/uploads" migrate node apps/api/dist/copy-storage-to-disk.js
else
  log "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY ausentes: arquivos de Materiais NÃO copiados"
fi

log "Subindo a API"
./dc up -d api >/dev/null
API_PORT=$(sed -n 's/^API_PORT=//p' db.env)
i=0; until curl -fsS --max-time 3 "http://127.0.0.1:$API_PORT/health" >/dev/null 2>&1; do
  i=$((i + 1)); [ $i -lt 45 ] || die "API não respondeu ao /health"; sleep 2
done
log "Migração concluída. Confira o site em https://t1.memorymed.cloud"
