#!/bin/sh
# Backup diário da turma (produção): banco + configuração + arquivos de Materiais → restic (cifrado, com
# desduplicação) → Google Drive via rclone. Instalado em /usr/local/sbin/turma-backup pelo workflow
# "VPS — manutenção" (acao=configurar-backup) e chamado pelo turma-backup.timer (root).
# Retenção: 7 diários, 4 semanais, 6 mensais.
set -eu
. /etc/turma-backup.env   # RESTIC_REPOSITORY, RESTIC_PASSWORD_FILE, RCLONE_CONFIG
export RESTIC_REPOSITORY RESTIC_PASSWORD_FILE RCLONE_CONFIG
PROD=/srv/turma-medicina/prod
STAGE=/var/backups/turma/stage
umask 077
rm -rf "$STAGE" && mkdir -p "$STAGE/config"
trap 'rm -rf "$STAGE"' EXIT

COUNT_SQL="SELECT table_name || '|' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM public.%I', table_name), false, true, '')))[1]::text FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1"

cd "$PROD"
# Só o schema public (como o dump do Supabase): restaura com deploy/scripts/restaurar-producao.sh.
# Contagens e dump em sequência; tabelas de uso contínuo (sessões, avisos) podem variar entre os dois.
./dc exec -T db psql -U postgres -d turma_medicina -At -c "$COUNT_SQL" > "$STAGE/contagens.txt"
./dc exec -T db pg_dump -U postgres -d turma_medicina --schema=public --format=custom > "$STAGE/turma-prod.dump"
cp .env db.env release.env "$STAGE/config/" 2>/dev/null || true
cp /etc/nginx/sites-available/turma-*.conf "$STAGE/config/" 2>/dev/null || true
# Arquivos de Materiais (volume da API), sem passar pelo container da API.
docker run --rm --network none -v turma-prod_uploads:/u:ro postgres:18-alpine tar -C /u -cf - . > "$STAGE/uploads.tar"

restic backup --quiet --tag turma --host turma-vps "$STAGE"
restic forget --quiet --tag turma --host turma-vps --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
echo "backup ok: $(date -u +%FT%TZ), dump $(du -h "$STAGE/turma-prod.dump" | cut -f1), arquivos $(du -h "$STAGE/uploads.tar" | cut -f1)"
