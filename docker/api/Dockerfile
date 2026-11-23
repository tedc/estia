# syntax=docker/dockerfile:1
# Production image of the API, the worker and the migrations (docs/deploy.md).
# Build from the repository root:  docker build -f docker/api/Dockerfile -t registro-api .
#   API (default):  node dist/main.js
#   worker:         node dist/worker.js
#   migrations:     node /app/packages/db/dist/migrate.js   (MIGRATION_DATABASE_URL, schema owner)
# Checked without Docker by `pnpm docker:check` (scripts/check-dockerfiles.mjs).

ARG NODE_VERSION=22
ARG PNPM_VERSION=11.1.2

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV CI=true
RUN npm install --global "pnpm@${PNPM_VERSION}" && npm cache clean --force

# Every workspace manifest, so the frozen lockfile matches; sources come later, for the cache.
FROM base AS manifests
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/verifica/package.json apps/verifica/
COPY apps/supplenze/package.json apps/supplenze/
COPY apps/orario/package.json apps/orario/
COPY apps/lezioni/package.json apps/lezioni/
COPY packages/domain/package.json packages/domain/
COPY packages/contracts/package.json packages/contracts/
COPY packages/db/package.json packages/db/
COPY packages/client/package.json packages/client/
COPY packages/ui/package.json packages/ui/
COPY packages/tool-kit/package.json packages/tool-kit/
COPY packages/test-paper/package.json packages/test-paper/
COPY packages/lesson-deck/package.json packages/lesson-deck/

# Build: every dependency (TypeScript, Nest CLI, SWC), then domain, contracts, db, lesson-deck and
# the API.
FROM manifests AS build
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/domain packages/domain
COPY packages/contracts packages/contracts
COPY packages/db packages/db
COPY packages/lesson-deck packages/lesson-deck
COPY apps/api apps/api
RUN pnpm --filter '@registro/api...' run build

# Only what the API needs at run time: production dependencies, no install scripts.
FROM manifests AS deps
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter '@registro/api...'

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ARG APP_VERSION=0.0.0-dev
ENV NODE_ENV=production \
    PORT=3001 \
    APP_VERSION=${APP_VERSION} \
    STORAGE_LOCAL_DIR=/app/apps/api/storage
WORKDIR /app
# Code and dependencies stay owned by root: the process can read them, never change them.
COPY --from=deps /repo ./
COPY --from=build /repo/packages/domain/dist packages/domain/dist
COPY --from=build /repo/packages/contracts/dist packages/contracts/dist
COPY --from=build /repo/packages/db/dist packages/db/dist
COPY --from=build /repo/packages/db/drizzle packages/db/drizzle
COPY --from=build /repo/packages/lesson-deck/dist packages/lesson-deck/dist
COPY --from=build /repo/apps/api/dist apps/api/dist
# The only writable folder: attachments with STORAGE_DRIVER=local (production uses s3).
RUN mkdir -p /app/apps/api/storage && chown node:node /app/apps/api/storage
WORKDIR /app/apps/api
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
