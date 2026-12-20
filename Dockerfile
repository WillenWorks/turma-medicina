# Imagem única da turma: API (Fastify) + build do site (copiado pelo deploy para o nginx do host).
# Montada no GitHub Actions; a VPS só baixa do GHCR e troca (sem build na VPS).
# syntax=docker/dockerfile:1

ARG NODE_IMAGE=node:24-alpine

# ---- dependências completas + build ----
FROM ${NODE_IMAGE} AS build
WORKDIR /src
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --include=dev --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps apps
ARG BUILD_ID=local
# O site chama a API pelo mesmo domínio (/api → nginx → API), como fazia o rewrite do Vercel.
ENV NODE_ENV=production VITE_API_URL=/api BUILD_ID=${BUILD_ID}
RUN npm run build

# ---- só as dependências de produção da API ----
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --omit=dev --workspace @turma/api --no-audit --no-fund \
 && npm cache clean --force

# ---- imagem final ----
FROM ${NODE_IMAGE}
ARG BUILD_ID=local
LABEL org.opencontainers.image.source="https://github.com/WillenWorks/turma-medicina" \
      org.opencontainers.image.description="Turma Medicina: API + build do site" \
      org.opencontainers.image.revision="${BUILD_ID}"
ENV NODE_ENV=production HOST=0.0.0.0 API_PORT=3333 LOCAL_UPLOAD_DIR=/data/uploads BUILD_ID=${BUILD_ID}
WORKDIR /app
COPY --from=deps --chown=root:root /app/node_modules ./node_modules
COPY --from=deps --chown=root:root /app/packages ./packages
COPY --from=build --chown=root:root /src/apps/api/package.json ./apps/api/package.json
COPY --from=build --chown=root:root /src/apps/api/dist ./apps/api/dist
COPY --from=build --chown=root:root /src/apps/api/migrations ./apps/api/migrations
COPY --from=build --chown=root:root /src/apps/web/dist ./web
# Em execução só o node é usado: sai o npm/corepack da imagem base (menos superfície e menos CVEs,
# ex.: o tar embutido no npm reprovado pelo Trivy). Arquivos de Materiais vão num volume em /data/uploads.
# apk upgrade: correções de segurança do Alpine que saem antes da nova imagem do node (ex.: busybox CVE-2026-124747).
RUN apk upgrade --no-cache \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
 && mkdir -p /data/uploads && chown node:node /data/uploads
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3333/health || exit 1
# migrate/seed rodam num container separado antes da troca (ver deploy/compose.yml).
CMD ["node", "apps/api/dist/server.js"]
