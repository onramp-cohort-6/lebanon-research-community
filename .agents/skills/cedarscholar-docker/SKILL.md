---
name: cedarscholar-docker
description: Use when editing apps/api/Dockerfile, apps/web/Dockerfile, .dockerignore or docker-compose.yml in CedarScholar, when an image build is slow or large, or when bumping a base image. Layer caching, npm ci, digest pinning, multi-stage builds and non-root containers, from the course's Docker and Containerization Handbook (DOCK).
---

# Docker images and Compose (CedarScholar)

Source: _Docker and Containerization Handbook_ (cited as `DOCK §n`).

Both Dockerfiles already follow the handbook's production checklist (DOCK Part 7). The job of this skill is to keep them that way, and to explain why each line is there before anyone "simplifies" it.

## What the Dockerfiles already do, and why

| Line in `apps/*/Dockerfile`                                              | Handbook rule                                           |
| ------------------------------------------------------------------------ | ------------------------------------------------------- |
| `FROM node:24.23.0-alpine@sha256:…`                                       | Pin the base image by digest (DOCK §4.3), small variant (§4.4) |
| `turbo prune` stage, then `COPY out/json` → `npm ci` → `COPY out/full`    | Copy the manifests, install, then copy the source (§3.4) |
| `RUN --mount=type=cache,target=/root/.npm npm ci`                        | `npm ci`, never `npm install` (§4.2)                    |
| `prod-deps` stage with `npm ci --omit=dev`, `runner` copies `dist` only  | Multi-stage build (§4.5)                                 |
| `COPY --chown=node:node` and `USER node`                                 | Non-root (§5.1)                                          |
| `mem_limit: 512m` in `docker-compose.yml`, not in the image              | Resource limits are set at runtime (§2.5)                |
| Named volumes `postgres_data`, `redis_data`, `storage_data`              | Persistent data lives in volumes (§2.1)                  |

## Rules when changing them

- **Order from least to most often changed** (DOCK §3.3–3.4). Changing a layer rebuilds every layer after it. Never put `COPY . .` before `npm ci`: then every source edit reinstalls every dependency.
- **The cache is not time-based.** A `RUN apk add …` stays cached even when the remote package lists change. Use `docker compose build --no-cache <service>` when you need a fresh run.
- **`.dockerignore` keeps the build context small and secret-free.** It excludes `node_modules`, `.next`, `dist`, `.env*` (except `.env.example`), `.git`, `docs`, `.agents` and `.claude`. Add any new large folder that isn't needed for the build (DOCK §4.1). A `.env` must never reach an image.
- **Commit `package-lock.json`; never edit it by hand** (DOCK §4.2). If `npm install` on a laptop rewrites unrelated entries (for example the Tailwind `wasm32-wasi` ones), don't commit that noise.
- **Bumping a pinned image is a deliberate change.** Update the digest on a schedule for security patches (DOCK §4.3):
  1. Get the new digest with `docker buildx imagetools inspect node:24.x-alpine`.
  2. Bump the tag and digest together, in both Dockerfiles.
  3. Follow the README's "Updating images" section.
- **Alpine uses musl.** A new native dependency can fail to build or behave differently on Alpine. Try it in the image, not just on the host (DOCK §4.4).
- **Non-root is defense in depth, not the fix** (DOCK §5.2). Uploads never touch the container's disk anyway: files go to S3 through `FilesService`.

## Why `make docker-up` / `npm run docker:up` can be slow

- It runs `docker compose --profile app up -d --build --wait`. That builds the `migrate`, `api` and `web` images, then waits for every healthcheck.
- The first build has no cache, so `turbo prune`, `npm ci` and `next build` all run in full.
- After that, a source change should only re-run from `COPY out/full` onward. If `npm ci` runs again, a manifest changed, or the cache was pruned.
- `--wait` also covers the migration, the seed and the API's healthcheck.

## Useful commands (DOCK Part 6)

```bash
docker compose --profile app images    # image names and sizes for this project
docker history <image>                 # layer sizes: find what bloats the image
docker compose --profile app build api # rebuild one image
docker builder prune                   # clear the build cache
docker compose exec api sh             # shell inside (Alpine: sh, not bash)
```

## Checklist (DOCK Part 7)

- [ ] Manifests are copied before the source; `npm ci` is used, with the npm cache mount
- [ ] The base image is pinned by digest, and the tag and digest are updated together in both Dockerfiles
- [ ] The final stage has no compilers, source files or dev dependencies
- [ ] `USER node`, and only directories the app must write to are `chown`ed
- [ ] `.dockerignore` covers new large or secret files
- [ ] Limits stay in `docker-compose.yml`, and data stays in named volumes
