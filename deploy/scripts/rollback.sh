#!/bin/sh
# Volta o ambiente para a versão anterior (imagem e site) registrada pelo último deploy.
# Uso: rollback.sh <prod|dev>   — a migração de banco NÃO é desfeita (use o backup pre-deploy se precisar).
set -eu
ENV_NAME=${1:?uso: rollback.sh <prod|dev>}
cd "/srv/turma-medicina/$ENV_NAME"
PREV=$(sed -n 's/^IMAGE_REF=//p' release.anterior.env 2>/dev/null || true)
[ -n "$PREV" ] || { echo "✖ não há versão anterior registrada" >&2; exit 1; }
exec ./scripts/deploy.sh "$ENV_NAME" "$PREV"
