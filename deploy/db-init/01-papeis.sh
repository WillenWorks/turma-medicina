#!/bin/sh
# Roda uma única vez, quando o volume do Postgres é criado (docker-entrypoint-initdb.d).
# Papéis:
#   postgres     superusuário do container: só init, backup e manutenção (nunca usado pela aplicação)
#   turma_owner  dono do schema public: roda as migrações e o seed (sem superusuário)
#   turma_api    usuário da API em execução: só lê e grava dados (sem DDL). BYPASSRLS porque as tabelas têm RLS
#                ligado sem políticas (0007) e, antes, a API entrava como dona das tabelas (que ignora RLS).
# Extensões no schema `extensions`, igual ao Supabase: o dump de lá restaura sem ajustes.
set -eu
: "${TURMA_OWNER_PASSWORD:?defina TURMA_OWNER_PASSWORD}"
: "${TURMA_API_PASSWORD:?defina TURMA_API_PASSWORD}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v db="$POSTGRES_DB" -v owner_pw="$TURMA_OWNER_PASSWORD" -v api_pw="$TURMA_API_PASSWORD" <<'SQL'
CREATE ROLE turma_owner LOGIN PASSWORD :'owner_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE turma_api LOGIN PASSWORD :'api_pw' NOSUPERUSER NOCREATEDB NOCREATEROLE BYPASSRLS CONNECTION LIMIT 30;

REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"db" TO turma_owner, turma_api;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
GRANT USAGE ON SCHEMA extensions TO turma_owner, turma_api;
ALTER DATABASE :"db" SET search_path = public, extensions;

ALTER SCHEMA public OWNER TO turma_owner;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO turma_api;

ALTER DEFAULT PRIVILEGES FOR ROLE turma_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO turma_api;
ALTER DEFAULT PRIVILEGES FOR ROLE turma_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO turma_api;
SQL
