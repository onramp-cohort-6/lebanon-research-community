# syntax=docker/dockerfile:1.7
# Build from the repo root: docker build -f apps/api/Dockerfile .
# Targets: migrate (one-shot: migrations + seed) and runner (the API).

FROM node:24-alpine AS base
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

FROM base AS runner
ENV NODE_ENV=production
COPY --from=builder /app ./
RUN npm prune --omit=dev && chown -R node:node /app
USER node
EXPOSE 3001
CMD ["node", "apps/api/dist/main.js"]
