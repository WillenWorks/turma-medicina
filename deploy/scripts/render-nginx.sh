#!/bin/sh
# Gera o vhost de um ambiente a partir do template.
# Uso: render-nginx.sh <prod|dev> <domínio> <porta da API> <template> > arquivo.conf
set -eu
ENV_NAME=$1 DOMAIN=$2 API_PORT=$3 TEMPLATE=$4
if [ "$ENV_NAME" != prod ]; then
  # Homologação (dev) e plataforma: senha no nginx e fora dos buscadores. Só dados fictícios.
  AUTH='auth_basic "Homologacao - turma"; auth_basic_user_file /etc/nginx/turma-dev.htpasswd;'
  NOINDEX='add_header X-Robots-Tag "noindex, nofollow" always;'
else
  AUTH='# produção: sem senha no nginx (o próprio site exige login)'
  NOINDEX=''
fi
sed -e "s|__ENV__|$ENV_NAME|g" -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__API_PORT__|$API_PORT|g" \
    -e "s|__AUTH__|$AUTH|" -e "s|__NOINDEX__|$NOINDEX|g" "$TEMPLATE"
