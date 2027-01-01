# Lebanon Research Community, Clubs & AI Paper Workspace

A workspace for Lebanon's research community: clubs, and AI-assisted work on research papers.

Onramp Cohort 6, Group 2.

## Team

- Mohamad Krayem
- Raef Krayem
- Jihad Ftouny

## Built on

This project is derived from the bootcamp starter Chris Shaddad gave us, [chrisshaddad/bootcamp-starter](https://github.com/chrisshaddad/bootcamp-starter): a full-stack monorepo with multi-tenant auth already wired in. Its full history is kept in this repo.

## Tech stack

| Layer       | Tech                                                               |
| ----------- | ------------------------------------------------------------------ |
| API         | NestJS 11, Zod validation, BullMQ                                  |
| Web         | Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui, SWR     |
| Database    | PostgreSQL 18 via Prisma                                           |
| Queue       | Redis + BullMQ                                                     |
| Search      | Meilisearch, with PostgreSQL as the fallback                       |
| Email (dev) | Mailpit                                                            |
| Files       | S3-compatible bucket: RustFS locally, Cloudflare R2 in production  |
| Build       | Turborepo                                                          |
| AI guidance | Single [`AGENTS.md`](AGENTS.md) for Claude / Cursor / Codex / etc. |

Pre-built: cookie-based magic-link sign-in that also creates accounts, a first-visit profile form, public institutions with nested faculties and departments, institution admins, a platform admin console, profile photos and PDF uploads straight to S3-compatible storage, and BullMQ-backed email sending.

## Prerequisites

- [Node.js 24 LTS](https://nodejs.org/) or newer (check with `node -v`); with npm 11.6.2, the version this repo pins, since a newer npm can rewrite `package-lock.json` on install (don't commit that change)
- [Docker Desktop](https://www.docker.com/), installed **and running**

## Quick start

From the project folder, in any terminal (PowerShell, Git Bash, macOS or Linux):

```bash
npm run setup   # first time only, takes a few minutes
npm run dev
```

- Web: <http://localhost:3000>
- API: <http://localhost:3001>
- Mailpit (catches every email the app sends): <http://localhost:8025>
- Storage console (uploaded photos and PDFs): <http://localhost:9001>, user `cedarscholar`, password `cedarscholar-dev-secret`

`npm run setup` checks Node and Docker, creates the `.env` files, installs dependencies, starts Postgres + Redis + Meilisearch + Mailpit + storage, applies the migrations and seeds sample data. It is safe to re-run: it never overwrites a value in your `.env` files, and it adds any key that `.env.example` gained since (after pulling task-77, for example, `SMTP_URL` and `MAILPIT_API_URL`), printing only the key names.

### Run everything in Docker

To test the whole app without Node installed, build and start every service in containers:

```bash
npm run docker:up     # builds api + web images, runs migrations and seed, waits until healthy
npm run docker:logs   # follow api and web logs
npm run docker:down   # stop (data volumes are kept)
```

The URLs are the same as above. Stop `npm run dev` first, because both use ports 3000 and 3001. If another project already uses 5433 or 6380, override the host ports: `POSTGRES_HOST_PORT=5434 REDIS_HOST_PORT=6381 npm run docker:up`.

### Signing in

There are no passwords. Request a link at <http://localhost:3000/login>, then open it from Mailpit. Any new address works too: the link creates the account and opens the first-visit form. The seed creates Lebanese institutions (AUB, LAU, USJ, LU, UOB, CNRS-L and its marine centre, plus one pending request) and these accounts:

| Account                       | What it can do                                               |
| ----------------------------- | ------------------------------------------------------------ |
| `admin@cedarscholar.local`    | Platform admin: reviews institution requests                 |
| `research.office@aub.example` | Admin of all of AUB                                          |
| `layla.haddad@aub.example`    | Researcher at AUB, admin of its Faculty of Arts and Sciences |
| `karim.nassar@cnrs.example`   | Admin of the CNRS-L marine centre                            |
| `elie.saad@aub.example`       | Researcher, no admin rights                                  |
| `omar.itani@example.com`      | Researcher abroad (Montreal), affiliated with USJ            |

The seed also fills the community for a demo: two clubs and a lab with members and ratings, verified achievements, connections (one waiting for Karim to accept) and four open-licence papers already indexed. The app runs without a Gemini key, but the reading modes then show placeholder text, and library search and Ask on a paper find nothing: set `GEMINI_API_KEY` in `apps/api/.env` before a demo. Details and the papers' licences: [papers/README.md](packages/database/prisma/seeders/papers/README.md).

## Everyday commands

| Command                         | What it does                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                   | Run web + api with hot reload (`Ctrl+C` to stop)                                                             |
| `npm run services:init`         | Start Postgres, Redis, Meilisearch, Mailpit and storage. They then restart with Docker until `services:stop` |
| `npm run services:stop`         | Stop them, keeping your data                                                                                 |
| `npm run setup`                 | Re-run after pulling changes that touch deps or database                                                     |
| `npm run format`                | Format code                                                                                                  |
| `npm run lint:fix`              | Auto-fix API lint issues                                                                                     |
| `npm test` / `npm run test:e2e` | Unit tests / API e2e tests (e2e needs the services)                                                          |

With `make` installed (Linux, macOS, WSL), the same commands have short names: run `make` to list them, for example `make dev`, `make services` or `make check` to run what CI runs. The `Makefile` only calls the npm scripts above, so both always do the same thing.

## Monorepo layout

| Path                         | Description                                |
| ---------------------------- | ------------------------------------------ |
| `apps/api`                   | NestJS backend                             |
| `apps/web`                   | Next.js frontend                           |
| `packages/database`          | Prisma schema, client, migrations, seeders |
| `packages/contracts`         | Zod schemas shared by api + web            |
| `packages/eslint-config`     | Shared ESLint config                       |
| `packages/typescript-config` | Shared TypeScript configs                  |

## Working with AI assistants

If you use Claude Code, Cursor, Codex, or another AI coding assistant: read [`AGENTS.md`](AGENTS.md) — it documents the conventions and rules every contributor (human or AI) should follow when working in this repo.

Project skills in `.agents/skills/` (linked into `.claude/skills/`) turn the course handbooks into CedarScholar rules, and assistants load them when the work matches: `cedarscholar-database`, `cedarscholar-docker`, `cedarscholar-frontend`, `cedarscholar-testing`, `cedarscholar-llm` and `cedarscholar-rag`. `postgres` is a third-party skill, pinned in `skills-lock.json`.

The shadcn MCP server is pre-configured in `.mcp.json` if you want your AI assistant to add UI components directly.

## How we work

Tasks live as Markdown files in [`backlog/`](backlog/), one per task, in one-week sprints. Anyone takes any ready task. See the board with `npx backlog.md board` (terminal) or `npx backlog.md browser` (web).

- **The rules:** [How we work](backlog/docs/doc-1%20-%20How-we-work.md): taking a task, reviews, the Definition of Done.
- **The plan:** [Sprint plan](backlog/docs/doc-2%20-%20Sprint-plan.md): the five sprints to Jan 8, the critical path, where each pass-bar item is covered.

### Branching strategy

- No direct pushes to `main`: changes land only through a pull request that is green and approved by a teammate other than its author. GitHub does not enforce this here (none of us is a repo admin), so it is a team rule: never merge a red or unapproved PR.
- **Always start from the latest `main`** (`git switch main && git pull`) and merge it into your branch whenever it moves, so nobody works on an old version of the code. A PR behind `main` fails CI. Why, and every rule the repo checks: [How we work](backlog/docs/doc-1%20-%20How-we-work.md#always-on-the-latest-main).
- One short-lived branch per task, from `main`: `feat/`, `fix/`, `chore/`, `docs/` or `test/`, then `task-<n>-<short-name>` (for example `feat/task-6-workspaces-api`).
- Claim a task on its branch and open a draft PR right away, so the team sees it is taken.
- Conventional Commits with the package as scope: `feat(api): add join request approval`.
- One concern per PR, under about 1,500 changed lines; the PR template filled, with the task ID linked.

## Quality gates

There are **no local git hooks**. Quality is checked in CI (`.github/workflows/ci.yml`) on every PR. To run the same checks before pushing:

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:e2e
```

CI runs these in parallel, and also runs the quick start above from a clean checkout, checks that the migrations match `schema.prisma`, builds the Docker images and warns about vulnerable dependencies. `ci-passed` is green only when every one of those jobs is. A PR that changes only task files and docs skips all of them except the format check.

## Database

The schema lives at [packages/database/prisma/schema.prisma](packages/database/prisma/schema.prisma). After editing it, create a migration:

```bash
npm run db:migrate -- --name add_projects
```

| Command                  | What it does                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `npm run db:migrate`     | Create + apply a migration from your schema changes, update the client                                             |
| `npm run db:deploy`      | Apply existing migrations, for example after pulling                                                               |
| `npm run db:app-role`    | Give the `cedar_app` role the API connects as its password (re-runnable)                                           |
| `npm run db:seed`        | Insert the sample data (safe to re-run)                                                                            |
| `npm run db:demo -- add` | Add demo people with connections; `-- remove` deletes them only                                                    |
| `npm run db:papers`      | Real papers for search: `-- add <file.jsonl>`, `-- remove` ([export](docs/search-plan.md#papers-from-the-scraper)) |
| `npm run search:rebuild` | Refill the search indexes from the database, with the API running                                                  |
| `npm run demo:papers`    | Rebuild the demo papers: `-- extract` (text) or `-- embed` (vectors)                                               |
| `npm run db:reset`       | Delete **all** local data, re-apply migrations and seed                                                            |
| `npm run db:generate`    | Regenerate the Prisma client                                                                                       |

Slow queries are found with `pg_stat_statements`, ranked by total time: see [docs/DATABASE_DESIGN.md §10](docs/DATABASE_DESIGN.md#finding-slow-queries).

### Updating images

Every image is pinned by tag **and** digest (`redis:8.12.1@sha256:…`), so a build never changes underneath you, but security fixes do not arrive by themselves either. Once a month, or for a security advisory:

1. `docker pull <image>:<new tag>`, then read its digest with `docker image inspect -f '{{index .RepoDigests 0}}' <image>:<new tag>`.
2. Replace tag and digest in `docker-compose.yml` (services) or the two Dockerfiles (`node`, keep it in step with `.nvmrc`).
3. Run `npm run docker:up` and the quality gates, then open a PR with only that change.

## Troubleshooting

When something looks off, run `npm run setup` again first. It fixes most of these.

- **Docker is not running** — start Docker Desktop and wait until it says it is ready.
- **Port already in use** — postgres uses :5433, redis :6380, meilisearch :7700, mailpit :8025/:1025, storage :9000/:9001, web :3000, api :3001. Postgres, Redis, Meilisearch and storage can be moved with `POSTGRES_HOST_PORT`, `REDIS_HOST_PORT`, `MEILI_HOST_PORT` and `STORAGE_HOST_PORT`; put the same port in the `.env` files. Otherwise, stop the conflicting process.
- **`Can't reach database server`** — the services are not running. `npm run services:init`.
- **`@repo/contracts` types not found** — run `npx tsc -p packages/contracts` once.
- **Prisma client out of date** — `npm run db:generate`.
- **`Invalid environment variables` on API startup** — compare `apps/api/.env` with `apps/api/.env.example`. Since file uploads, an older `.env` needs the `S3_*` lines copied over.
- **`permission denied` or empty clubs after pulling (task-26)** — the API now connects as `cedar_app`, not `postgres`: set `DATABASE_URL` and `TEST_OWNER_DATABASE_URL` in `apps/api/.env` as in `apps/api/.env.example`, then `npm run setup`.
- **Start over** — `docker compose down -v` (wipes local DB data), then `npm run setup`.
- **Database is empty after pulling** — older versions of `docker-compose.yml` did not store Postgres data in the named volume. Run `npm run setup`.
