#!/bin/sh
# Troca a versão da turma num ambiente da VPS. Chamado pelo workflow "Deploy" (usuário deploy, por SSH).
# Uso: deploy.sh <prod|dev> <imagem:tag>
# Passos: baixa a imagem → separa o build do site → backup rápido do banco → migração/seed (container que sai)
#         → sobe a API nova → checa /health → aponta o site para o build novo. Falhou a saúde: volta a imagem e o
#         site anteriores. A migração não é desfeita (são só para a frente); o backup pre-deploy fica em backups/.
set -eu

ENV_NAME=${1:?uso: deploy.sh <prod|dev> <imagem:tag>}
NEW_IMAGE=${2:?uso: deploy.sh <prod|dev> <imagem:tag>}
case "$ENV_NAME" in prod|dev|plataforma) ;; *) echo "ambiente inválido: $ENV_NAME" >&2; exit 2 ;; esac
BASE=/srv/turma-medicina/$ENV_NAME
cd "$BASE"

log() { printf '==> %s\n' "$*"; }
die() { printf '✖ %s\n' "$*" >&2; exit 1; }
[ -f .env ] || die "$BASE/.env não existe (rode o workflow 'VPS — manutenção' → configurar-ambiente)"
[ -f db.env ] || die "$BASE/db.env não existe (rode o workflow 'VPS — manutenção' → configurar-ambiente)"
API_PORT=$(sed -n 's/^API_PORT=//p' db.env)
[ -n "$API_PORT" ] || die "API_PORT ausente em db.env"
PREV_IMAGE=$(sed -n 's/^IMAGE_REF=//p' release.env 2>/dev/null || true)
NEW_TAG=${NEW_IMAGE##*:}
PREV_WEB=$(readlink web/current 2>/dev/null || true)
umask 022
# O compose exige IMAGE_REF; até a troca, vale a versão em uso (ou a nova, no primeiro deploy).
export IMAGE_REF="${PREV_IMAGE:-$NEW_IMAGE}"

health() {
  i=0
  while [ $i -lt 45 ]; do
    if curl -fsS --max-time 3 "http://127.0.0.1:$API_PORT/health" >/dev/null 2>&1; then return 0; fi
    i=$((i + 1)); sleep 2
  done
  return 1
}

log "Ambiente $ENV_NAME: $PREV_IMAGE → $NEW_IMAGE"
docker pull -q "$NEW_IMAGE" >/dev/null

log "Separando o build do site"
mkdir -p web/releases
if [ ! -d "web/releases/$NEW_TAG" ]; then
  tmp=$(mktemp -d web/.novo.XXXXXX)
  cid=$(docker create "$NEW_IMAGE")
  docker cp "$cid:/app/web/." "$tmp/" >/dev/null
  docker rm "$cid" >/dev/null
  chmod -R u=rwX,go=rX "$tmp"   # o nginx (www-data) só lê
  mv "$tmp" "web/releases/$NEW_TAG"
fi

log "Banco"
./dc up -d --wait db >/dev/null
mkdir -p backups && chmod 700 backups
if ./dc exec -T db psql -U postgres -d turma_medicina -Atc "SELECT to_regclass('public.schema_migrations') IS NOT NULL" | grep -q t; then
  dump="backups/pre-deploy-$(date -u +%Y%m%dT%H%M%SZ)-$NEW_TAG.dump"
  ( umask 077; ./dc exec -T db pg_dump -U postgres -d turma_medicina --format=custom > "$dump" )
  log "Backup rápido: $dump ($(du -h "$dump" | cut -f1))"
  # Guarda os 5 mais recentes.
  ls -1t backups/pre-deploy-*.dump 2>/dev/null | tail -n +6 | xargs -r rm -f
fi

log "Migrações e seed"
IMAGE_REF="$NEW_IMAGE" ./dc run --rm migrate || die "migração falhou: nada foi trocado (API e site continuam na versão anterior)"

log "Papel com RLS da API (turma_rls)"
./dc exec -T db psql -q -v ON_ERROR_STOP=1 -U postgres -d turma_medicina < db-init/02-papel-rls.sql \
  || die "papel turma_rls falhou: nada foi trocado (API e site continuam na versão anterior)"

log "Subindo a API nova"
IMAGE_REF="$NEW_IMAGE" ./dc up -d --no-deps api >/dev/null
if ! health; then
  printf '✖ /health não respondeu com a versão nova\n' >&2
  ./dc logs --tail 80 api >&2 || true
  if [ -n "$PREV_IMAGE" ]; then
    log "Voltando para $PREV_IMAGE"
    IMAGE_REF="$PREV_IMAGE" ./dc up -d --no-deps api >/dev/null
    health && log "Versão anterior no ar." || printf '✖ a versão anterior também não respondeu\n' >&2
  fi
  exit 1
fi

log "Apontando o site para o build novo"
ln -sfn "releases/$NEW_TAG" web/current.novo
mv -T web/current.novo web/current
printf 'IMAGE_REF=%s\n' "$NEW_IMAGE" > release.env.novo && mv release.env.novo release.env
[ -n "$PREV_IMAGE" ] && printf 'IMAGE_REF=%s\n' "$PREV_IMAGE" > release.anterior.env

log "Limpeza (guarda 5 builds do site e 3 imagens)"
keep_prev=${PREV_WEB#releases/}
ls -1t web/releases | tail -n +6 | while read -r old; do
  [ "$old" = "$NEW_TAG" ] || [ "$old" = "$keep_prev" ] || rm -rf "web/releases/$old"
done
repo=${NEW_IMAGE%:*}
docker images "$repo" --format '{{.Repository}}:{{.Tag}}' | tail -n +4 | while read -r img; do
  [ "$img" = "$NEW_IMAGE" ] || [ "$img" = "$PREV_IMAGE" ] || docker rmi "$img" >/dev/null 2>&1 || true
done

log "Pronto: $ENV_NAME em $NEW_TAG"
