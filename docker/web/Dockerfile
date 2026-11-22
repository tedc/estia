# syntax=docker/dockerfile:1
# Production image of the webapp (docs/deploy.md): the standalone server of Next.js.
# Build from the repository root, with the public address of the API, which Next.js writes into
# the browser bundle at build time (one image per API address):
#   docker build -f docker/web/Dockerfile \
#     --build-arg NEXT_PUBLIC_API_URL=https://api.example.it -t registro-web .
# Checked without Docker by `pnpm docker:check` (scripts/check-dockerfiles.mjs).

ARG NODE_VERSION=22
ARG PNPM_VERSION=11.1.2

FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV CI=true
RUN npm install --global "pnpm@${PNPM_VERSION}" && npm cache clean --force

FROM base AS build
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
RUN pnpm install --frozen-lockfile
COPY tsconfig.base.json ./
COPY packages/contracts packages/contracts
COPY packages/ui packages/ui
COPY apps/web apps/web
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter '@registro/web...' run build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
# Owned by root: the server reads its bundle, never changes it. Next.js writes only its cache.
COPY --from=build /repo/apps/web/.next/standalone ./
COPY --from=build /repo/apps/web/.next/static apps/web/.next/static
COPY --from=build /repo/apps/web/public apps/web/public
RUN mkdir -p /app/apps/web/.next/cache && chown node:node /app/apps/web/.next/cache
WORKDIR /app/apps/web
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/').then(r=>process.exit(r.status<500?0:1),()=>process.exit(1))"]
CMD ["node", "server.js"]
