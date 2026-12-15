#!/bin/sh
# Gera o vhost de um ambiente a partir do template.
# Uso: [SERVER_NAMES='dom a.dom'] render-nginx.sh <prod|dev|plataforma> <domínio> <porta da API> <template> > arquivo.conf
# SERVER_NAMES (opcional): nomes atendidos pelo vhost; padrão = só o domínio (turmas da plataforma: spec 0023).
set -eu
ENV_NAME=$1 DOMAIN=$2 API_PORT=$3 TEMPLATE=$4
NAMES=${SERVER_NAMES:-$DOMAIN}
if [ "$ENV_NAME" = dev ]; then
  # Homologação (dev): senha no nginx e fora dos buscadores. Só dados fictícios.
  AUTH='auth_basic "Homologacao - turma"; auth_basic_user_file /etc/nginx/turma-dev.htpasswd;'
  NOINDEX='add_header X-Robots-Tag "noindex, nofollow" always;'
elif [ "$ENV_NAME" = plataforma ]; then
  # Plataforma de testes: sem senha no nginx (o site pede o acesso geral AdminMed), mas fora dos buscadores.
  AUTH='# plataforma: acesso geral no próprio site'
  NOINDEX='add_header X-Robots-Tag "noindex, nofollow" always;'
else
  AUTH='# produção: sem senha no nginx (o próprio site exige login)'
  NOINDEX=''
fi
sed -e "s|__ENV__|$ENV_NAME|g" -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__API_PORT__|$API_PORT|g" -e "s|__SERVER_NAMES__|$NAMES|g" \
    -e "s|__AUTH__|$AUTH|" -e "s|__NOINDEX__|$NOINDEX|g" "$TEMPLATE"
