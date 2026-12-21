# syntax=docker/dockerfile:1.7
# Build from the repo root: docker build -f apps/api/Dockerfile .
# Targets: migrate (one-shot: migrations + seed) and runner (the API).

# Pinned by digest too: a tag can move, a digest cannot (README, "Updating images")
FROM node:24.23.0-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS base
WORKDIR /app

# Keep only the api and its workspace dependencies
FROM base AS pruner
RUN npm install -g turbo@2.11.13
COPY . .
RUN turbo prune api --docker

FROM base AS builder
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,target=/root/.npm npm ci
COPY --from=pruner /app/out/full/ .
# prisma generate reads the config, which needs a URL; nothing connects at build time
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN npx turbo run build --filter=api

# Applies migrations, then seeds (both safe to re-run), then exits
FROM builder AS migrate
ENV DATABASE_URL=
CMD ["sh", "-c", "npm run db:deploy && npm run db:seed"]

# Production dependencies only. Cached until a package.json or the lockfile
# changes, so a code change never reinstalls or re-chowns node_modules.
FROM base AS prod-deps
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev

FROM base AS runner
ENV NODE_ENV=production
COPY --from=prod-deps --chown=node:node /app ./
# Only the compiled output of the api and the workspace packages it imports
COPY --from=builder --chown=node:node /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=node:node /app/packages/database/dist ./packages/database/dist
COPY --from=builder --chown=node:node /app/packages/contracts/dist ./packages/contracts/dist
COPY --from=builder --chown=node:node /app/packages/emails/dist ./packages/emails/dist
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
