#!/bin/sh
# Teste de restauração (mensal, e sob demanda pelo workflow): baixa o backup mais recente do Google Drive,
# restaura num Postgres 18 descartável (sem rede) e compara as contagens com as gravadas na hora do backup.
# Falha (exit 1) se uma tabela essencial divergir. Backup não testado não conta.
set -eu
. /etc/turma-backup.env
export RESTIC_REPOSITORY RESTIC_PASSWORD_FILE RCLONE_CONFIG
umask 077
TMP=$(mktemp -d /var/backups/turma/restore.XXXXXX)
NAME=turma-restore-test
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; rm -rf "$TMP"; }
trap cleanup EXIT
# Tabelas que não podem divergir. As de uso contínuo (sessões, avisos, códigos) só aparecem como aviso.
ESSENCIAIS="users students events tasks class_logs materials schema_migrations class_groups disciplines schedule_slots wall_posts"

restic check --quiet
restic restore latest --quiet --tag turma --host turma-vps --target "$TMP"
DIR="$TMP/var/backups/turma/stage"
[ -s "$DIR/turma-prod.dump" ] || { echo "✖ dump ausente no backup"; exit 1; }
tar -tf "$DIR/uploads.tar" >/dev/null || { echo "✖ uploads.tar corrompido"; exit 1; }

docker run -d --name "$NAME" --network none -e POSTGRES_PASSWORD=restore -v "$DIR:/in:ro" postgres:18-alpine >/dev/null
i=0; until docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; do
  i=$((i + 1)); [ $i -lt 60 ] || { echo "✖ Postgres de teste não subiu"; exit 1; }; sleep 1
done
# O dump traz só o schema public: as extensões vão antes, nos mesmos schemas da produção.
docker exec "$NAME" psql -q -U postgres -v ON_ERROR_STOP=1 -c 'CREATE SCHEMA extensions; CREATE EXTENSION "uuid-ossp" WITH SCHEMA extensions; CREATE EXTENSION unaccent WITH SCHEMA public;'
docker exec "$NAME" sh -c 'pg_restore -l /in/turma-prod.dump | grep -v " SCHEMA - public " > /tmp/lista && pg_restore -U postgres -d postgres --no-owner --no-privileges --exit-on-error -L /tmp/lista /in/turma-prod.dump'

COUNT_SQL="SELECT table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1"
docker exec "$NAME" psql -U postgres -At -c "$COUNT_SQL" > "$TMP/restaurado.txt"

falhou=0
while IFS='|' read -r tabela esperado; do
  obtido=$(sed -n "s/^$tabela|//p" "$TMP/restaurado.txt")
  if [ "$obtido" != "$esperado" ]; then
    case " $ESSENCIAIS " in
      *" $tabela "*) echo "✖ $tabela: backup tinha $esperado, restaurado $obtido"; falhou=1 ;;
      *) echo "! $tabela: $esperado → $obtido (tabela de uso contínuo, só aviso)" ;;
    esac
  fi
done < "$DIR/contagens.txt"
[ $falhou -eq 0 ] || exit 1
snap=$(restic snapshots --tag turma --latest 1 --compact | sed -n '3p')
echo "restauração ok: $(wc -l < "$DIR/contagens.txt") tabelas conferidas · $snap"
