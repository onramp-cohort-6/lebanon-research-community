# syntax=docker/dockerfile:1.7
# Build from the repo root: docker build -f apps/web/Dockerfile .

# Pinned by digest too: a tag can move, a digest cannot (README, "Updating images")
FROM node:24.23.0-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS base
WORKDIR /app

FROM base AS pruner
RUN npm install -g turbo@2.11.13
COPY . .
RUN turbo prune web --docker

FROM base AS builder
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,target=/root/.npm npm ci
COPY --from=pruner /app/out/full/ .
# NEXT_PUBLIC_* values are inlined into the browser bundle at build time
ARG NEXT_PUBLIC_API_URL=http://localhost:3001
ARG NEXT_PUBLIC_API_MOCKS=true
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_API_MOCKS=$NEXT_PUBLIC_API_MOCKS \
    NEXT_TELEMETRY_DISABLED=1
RUN npx turbo run build --filter=web

# Standalone output: only the traced server files, no node_modules tree
FROM base AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=builder --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
