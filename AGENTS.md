# AGENTS.md

Instructions for AI coding assistants (Claude Code, Cursor, Codex, Aider, etc.) working in this repo. Read this file before writing code.

## What this repo is

CedarScholar, the research community of Lebanon and its diaspora, built on a Turborepo full-stack starter. Product and tenancy rules: `PROJECT_CONTEXT.md`; architecture and Decision Log: `ARCHITECTURE.md`; data model: `docs/DATABASE_DESIGN.md`.

## Stack

- **`apps/api`** — NestJS 11 on port 3001
- **`apps/web`** — Next.js 16 (App Router) + React 19 + Tailwind v4 + shadcn/ui on port 3000
- **`packages/database`** — Prisma 7 + PostgreSQL 18, exported as `@repo/db`
- **`packages/contracts`** — Zod schemas shared by api + web, exported as `@repo/contracts`
- **Docker services** — Postgres :5433, Redis :6380, Meilisearch :7700, Mailpit :8025, S3-compatible storage :9000 (console :9001)

## Dev workflow

```bash
npm run setup        # first run: .env files, install, docker services, migrate, seed (safe to re-run)
npm run dev          # web :3000, api :3001, mailpit :8025
```

## Conventions (read before editing)

### Shared contracts — the most important rule

Every request/response shape on the wire is a Zod schema in `packages/contracts/src/<resource>/`. Both the API and the web app import from `@repo/contracts`.

**Never** define a DTO inline in `apps/api` or a request/response type in `apps/web`. If it's on the wire, it lives in contracts. This is the single most-violated rule and the source of most type-drift bugs.

After changing contracts, run `npx tsc -p packages/contracts` to rebuild before downstream type-checking.

### Tenancy and permissions

There are no global roles. Permissions come from three places:

- `User.isPlatformAdmin`: platform moderation (reviewing institution requests). Restrict a route with `@PlatformAdmin()`.
- `OrganizationAdmin` rows: rights over one institution, or one of its units (`unitId`; null means the whole institution). Check them in the service that owns the resource.
- `Membership` rows: a role per club or lab.

An `Organization` is a **public institution** (AUB, LAU, CNRS-L), not a tenant. The tenant is the **workspace**: tenant-scoped models carry a `workspaceId` FK indexed with `@@index([workspaceId])`.

**Every Prisma query on a tenant-scoped model must filter by `workspaceId`.** No exceptions. Cross-tenant leakage is the #1 security bug in multi-tenant SaaS. The filter lives in one place, so a service cannot forget it (task-4):

1. **Route:** tenant routes are `/workspaces/:workspaceId/...`. The global `WorkspaceGuard` (`src/auth/guards/`) checks the caller's `Membership` on every route with that param: a non-member gets **404** (as if the workspace did not exist), a member below `@WorkspaceRole('MODERATOR' | 'ADMIN')` gets **403**. `@NonMembersAllowed()` opts a route out (the public club card, a join request); it must then not touch tenant tables.
2. **Controller:** `@CurrentWorkspace() scope: WorkspaceScope` gives `{ workspaceId, userId, role }`. Pass it to the service.
3. **Service:** reach tenant tables only through `this.prisma.forWorkspace(scope.workspaceId, scope.userId, (tx) => ...)`. It runs one transaction, sets `app.workspace_id` and `app.user_id` for row-level security (task-26), and filters every model with a `workspaceId` column (and `Workspace` by `id`): reads and updates are ANDed with the workspace, creates get its `workspaceId` (or `workspace: { connect }` when the row sets relations), and naming another workspace throws.
   - **Nested writes are refused**, because the filter covers only the top-level model: `tx.user.update({ data: { memberships: { deleteMany: {} } } })` would reach every workspace. Write each table with its own call; the transaction keeps them atomic. The one exception is `connect` from a tenant row to a public row it points at by its own `<relation>Id` column (`Membership.user`). A `connect` from the other side is refused: `tx.workspace.update({ data: { memberships: { connect: ... } } })` would move another club's membership, role included, into this one.
   - **Reads of tenant rows through a public model are refused**, at any depth (`include`, `select`, `_count`): `user.memberships` would list every club. Start from the tenant model (`tx.membership.findMany({ include: { user: true } })`). Relation filters in a public model's `where` (`user: { memberships: { some: ... } }`) and raw SQL are not checked: filter `$queryRaw` by `workspace_id` yourself.
   - **Another workspace's row is simply not found**, so `update`, `delete` and `findUniqueOrThrow` by its key throw Prisma `P2025`, which no filter maps: the caller gets a 500. Use `updateMany`/`deleteMany` and check `count`, or `findFirst` and throw `NotFoundException`.
   - **Database work only in the callback.** It holds a pooled connection and fails after 10 s (`maxWait` 5 s): call `AiService`, mail and storage before or after `forWorkspace`, never inside it.

PostgreSQL row-level security enforces the same rule (task-26): the API connects as the restricted `cedar_app` role, and tenant tables have forced RLS with policies on `app.workspace_id` and membership. `membership` is readable by everyone (who is in which club is public directory information) but written only in scope. A new tenant table needs its policies in the same migration, or `test/row-level-security.e2e-spec.ts` fails; e2e fixtures write tenant tables through `test/owner-prisma.ts`. Design and production notes: `docs/row-level-security.md`.

The guard's membership lookup, `audit_log` and `ai_run` rows with no workspace (an institution's decisions, `achievements.service.ts`; an AI call made outside a club), `FilesService`'s reads and writes of `stored_file` (a file is reached by id from any route; they run in `this.prisma.forUser(...)`, and a paper PDF's membership check is there too), cross-workspace reads by the caller's own `userId` ("my workspaces"; "my sessions", "my reading", the feed and a post opened by id, in `forUser`), the indexing job's choice of whom to act as (the member who added the paper while still in the club, else its oldest admin or moderator: `paper-index.service.ts`, task-20), an invitation read by the person it was sent to, by its token, in `forUser`, the public directory (`workspace` columns and member counts for the club cards, and which clubs a person is in on their profile: never what is inside a club), and system jobs that read across clubs through a `SECURITY DEFINER` function in the `app` schema (the nightly ranking, the file cleanup) are the only tenant queries outside `forWorkspace`. Rows with no workspace that belong to a user are written through `this.prisma.forUser(userId, (tx) => ...)`, which sets `app.user_id` so RLS can tie them to that user. `AiService` counts and records a club's `ai_run` rows in their own short `forWorkspace` calls, never around the model call. A club is created with its first ADMIN membership by `this.prisma.forNewWorkspace(userId, data)` (`clubs.service.ts`). Since `stored_file` has a `workspaceId` (paper PDFs, task-17), it is a tenant table: inside `forWorkspace`, read a user's avatar by `avatarFileId`, never `include: { avatarFile }`.

**Derived private tables carry `workspaceId` too**: paper ratings, summaries, notes, chat messages and citations, even though their parent row already has it. Then `forWorkspace` scopes them with no join, every RLS policy is a plain column check, and a bug that joins the wrong parent still cannot cross tenants (`docs/schema-review.md` §3).

**A tenant table that points at another tenant table uses a composite foreign key** `(workspace_id, <parent>_id)` to `<parent>(workspace_id, id)` (with `@@unique([workspaceId, id])` on the parent). `forWorkspace` checks a row's own `workspaceId`, not where its foreign keys lead, so without it a note in club A could point at a paper in club B; with it, the database refuses the link.

### NestJS (`apps/api`)

- One folder per feature: `src/<feature>/<feature>.{controller,service,module}.ts`. Register the module in `app.module.ts`.
- Validate every request body / query with `ZodValidationPipe` from `src/common/pipes/`. Schemas come from `@repo/contracts`. Pass it to the parameter (`@Body(new ZodValidationPipe(schema))`), not `@UsePipes`, which would also run it on `@CurrentUser()` and route params.
- Database access only through `PrismaService` (extends `PrismaClient`, in `src/database/`). Never `new PrismaClient()` outside `packages/database`.
- Routes are protected by default (global `AuthGuard`). Use `@Public()` to opt out, `@PlatformAdmin()` to restrict to platform admins, `@CurrentUser()` to get the calling user. Workspace routes: see "Tenancy and permissions" above.
- Cookie-based sessions (`cedarscholar_session`, `HttpOnly`, 7-day TTL). Magic-link auth only — no passwords. A link for an unknown address creates the account when it is used (never when it is requested); new accounts finish the `/welcome` form (`PATCH /me`). Magic-link requests are rate-limited per address and per IP in Redis (`RateLimitService`).
- Rate limits: every route is limited per IP and per user by global guards. Put `@RateLimit(AI_RATE_LIMIT)` (from `src/auth/rate-limit.constants.ts`) on every route that calls a model, and `@RateLimit({ limit, windowSeconds })` on any other expensive route (one that sends mail, for example). `@SkipRateLimit()` is only for health checks. See ARCHITECTURE.md "Rate limits and errors".
- AI calls go only through `AiService` (`src/ai/`), which meters each call in `ai_run`. **Batch to save cost:** pass all of a job's texts to one `embed` call (it sends up to 100 per request), never one call per chunk in a loop; and work nobody waits for on screen (indexing a paper, digests, recommendations) should use the Gemini Batch API at half the price once it exists in `AiService` (task-64). Streaming chat is only for answers a user is watching. See ARCHITECTURE.md "AI provider".
- To notify someone (the bell, and an email if they agreed), call `this.notifications.create(tx, { userId, workspaceId, kind, text, href, key, email })` **inside** the transaction of the action that causes it, then `this.notifications.dispatch([id], workspaceId)` after it commits. The `key` makes a re-run harmless: include the event's time where the same event can happen again. Texts hold public facts only. See ARCHITECTURE.md "Notifications".
- Public search (`src/search/`, task-111): Meilisearch holds a copy of public data only, never club content. When a change adds a public field to search or to a search filter, update `search-documents.service.ts`, `index-settings.ts` (raise `INDEX_VERSION`) and, for a new table, its `search_outbox` trigger. Load what a search returns from PostgreSQL and check it is public. See ARCHITECTURE.md "Public search".
- Async work goes through BullMQ. See `src/mail/` for the canonical pattern: constants → module → service → processor. A service that holds a connection closes it in `onApplicationShutdown`, never `onModuleDestroy`: running jobs finish first (ARCHITECTURE.md "Shutdown").
- Email: call `MailService.enqueue({ template, to, props })` after your transaction commits; never send inline. It never throws, so an email cannot fail the operation (only the sign-in link passes `{ required: true }`). Templates live in `packages/emails`; a notification email also needs the person's consent (`EmailPreferencesService.allows`). A consented email (not sign-in, not an invitation) passes `unsubscribe: { userId, category }` on the job.
- Files: never accept file bytes in the API. Use `FilesService` (presigned upload, `complete` checks size and real type) and point your row at `stored_file`; add a purpose to `fileRules` in contracts for a new kind of file. Only `StorageService` talks to the bucket. See `docs/DATABASE_DESIGN.md` §11.
- Errors: throw NestJS exceptions (`NotFoundException`, `UnauthorizedException`, `BadRequestException`). Don't return error envelopes and don't catch errors just to rethrow them: the global `ApiExceptionFilter` gives every error the `ApiErrorResponse` shape from contracts, and turns anything else into a generic 500 it logs with the request ID. Put only what the caller may see in an exception's message.
- Environment variables are validated at startup in `src/config/env.ts`. Add new ones there, in `env.d.ts`, in `.env.example`, and in `turbo.json`.
- Tests: `*.spec.ts` next to the code (mock `PrismaService`), `test/*.e2e-spec.ts` for e2e. CI runs both.
- Logging: every service uses NestJS's `Logger` (`private readonly logger = new Logger(MyService.name)`). **Never `console.log` in `apps/api/src/`.** `console.*` is fine in CLI scripts under `packages/database/prisma/seeders/` because they're one-shot scripts, not the running server.

### Next.js (`apps/web`)

- Default to server components. Add `'use client'` only when you need state, effects, hooks, or browser APIs.
- Protected routes go under `app/(authenticated)/`. The `proxy.ts` middleware short-circuits unauthed access.
- Data fetching = SWR hooks under `hooks/`, one per resource. Type with `@repo/contracts` types. See `hooks/use-organizations.ts` for the pattern.
- API calls go through `lib/api.ts`. Errors become `ApiError` instances — catch in submit handlers and toast.
- Forms = `react-hook-form` + `zodResolver(<schema from contracts>)`. See `app/login/page.tsx`.
- UI primitives live in `components/ui/` and come from shadcn. **Don't hand-edit them.** Use `npx shadcn@latest add <component>` or the shadcn MCP server (configured in `.mcp.json`).
- Tailwind v4. Use the design tokens (`primary-base`, `primary-100`, `gray-*`, `error`) defined in `globals.css`.
- Error / loading UX: `app/loading.tsx`, `app/error.tsx`, `app/not-found.tsx` provide global defaults. Add route-scoped versions under any segment (e.g., `app/(authenticated)/projects/error.tsx`) when a specific area needs different treatment.
- Don't leave `console.log` in committed code. Use `console.error` for unexpected failures you want surfaced (the `app/error.tsx` boundary already does this); for everything else, surface to the user via `toast`.

### Prisma (`packages/database`)

- Two schemas: `public` for user-facing models, `private` for sensitive data (`Session`, `MagicLink`). Every model declares `@@schema(...)`.
- UUID primary keys (`@id @default(uuid())`), `createdAt`/`updatedAt` on every mutable model.
- Index every FK with `@@index([fkField])`, unless the field is already `@unique`.
- Cascade for owned children, `SetNull` for soft refs.
- Never hand-edit the SQL Prisma generates. Edit the schema, then run `npm run db:migrate -- --name <change>` (also regenerates the client).
- Exception, for what Prisma cannot express (`CHECK` constraints, partial or expression indexes, pgvector, RLS): generate with `--create-only`, **append** the raw SQL to the end of the generated file under a comment, then apply. The PR needs a reviewer's approval for it. Write "unique, NULL counts as a value" as two partial unique indexes, not `NULLS NOT DISTINCT`: Prisma ignores partial indexes when diffing but would drop the other kind. Check with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`, which must print an empty migration.
- Every new migration starts with `SET lock_timeout = '5s';`, the only line ever added **above** Prisma's SQL: a DDL statement waiting for a lock would otherwise queue every query behind it. If a deploy times out, rerun it at a quieter time.
- Database names are snake_case through `@map`/`@@map`; keys are `@default(uuid(7)) @db.Uuid`; timestamps are `@db.Timestamptz(3)` (`docs/DATABASE_DESIGN.md` §10).
- **Demo people** (`prisma/seeders/demoPeople.ts`, `npm run db:demo -- add` / `-- remove`) are marked researchers (`@demo.cedarscholar.local`) and connections in every state, for trying the connections pages; `remove` deletes only them. When you change the `user_account`, `researcher_profile`, `affiliation`, `post` or `connection` tables, or add a table that hangs off a user, update this script in the same PR and run both commands once.
- Migrations and `prisma generate` are interactive — when scripting, always pass `--name <name>` explicitly to avoid hangs.

### Contracts (`packages/contracts`)

- One schema per file. Filename matches purpose: `<resource>-create.request.ts`, `<resource>-list.response.ts`, `<resource>.response.ts`.
- Export both the schema and the inferred type:
  ```ts
  export const fooSchema = z.object({ ... });
  export type Foo = z.infer<typeof fooSchema>;
  ```
- Update both the folder `index.ts` and `packages/contracts/src/index.ts` after adding a file.
- No business logic (`.refine()` with DB lookups, etc.) — shape only.

## Task board (`backlog/`)

Work is tracked as Markdown task files in `backlog/tasks/`, managed with the Backlog.md CLI. How the team uses it: `backlog/docs/doc-1 - How-we-work.md`. When you work on a task:

- **Use the CLI, never hand-edit a task's frontmatter:** `npx backlog.md task ...`, with `--plain` for readable output.
- **Before starting:** find ready work with `npx backlog.md task list --ready -m "Sprint <n>" --plain`, then check `npx backlog.md board` (after `git fetch`): the board reads every branch, so it shows tasks already claimed on someone else's branch.
- **Start from the latest `main`:** `git switch main && git pull` before creating the task's branch, and `git merge main` into it whenever `main` moves. Three people change the code at once; an old base means conflicts and PRs that break the new `main`. A PR behind `main` fails the `PR rules` check.
- **Claim on the task's own branch** (`feat/task-<n>-<short-name>`): `npx backlog.md task edit task-<n> -s "In Progress" -a @<github-login>`, commit, push, open a draft PR.
- **As you go:** tick each met criterion with `--check-ac <i>` and each Definition of Done item with `--check-dod <i>`.
- **To finish, in the same PR:** every criterion and DoD item ticked, `-s Done`, and the task ID in the PR template's "Link to issue or ticket".
- **New work found along the way** becomes a new task (`npx backlog.md task create "<title>" -m "Sprint <n>" -l <area> --ac "..."`), not a wider current one.
- Task files change only through PRs, like everything else on `main`.

## Quality gates

There are **no local git hooks**. CI runs on every PR (`.github/workflows/ci.yml`):

```bash
npm run lint
npm run check-types
npm test
npm run format:check
npm run build
npm run test:e2e     # needs npm run services:init
```

Run those commands locally before pushing if you want a pre-flight check. Each is its own parallel job. CI also runs the README quick start, checks that the migrations match `schema.prisma`, builds both Docker images and audits dependencies (a warning only). A new CI job must be added to the `needs` of `ci-passed`, or its failure will not block a merge. A PR that changes only task files and docs (`backlog/`, `docs/`, `.agents/`, `.claude/`, Markdown other than the root `README.md`) runs only `format` and the PR rules; give a new job that builds or tests code the same `needs: changes` and `if:` as the others (`.github/scripts/changes-code.sh`, task-88).

`.github/workflows/pr-rules.yml` also checks every PR: the branch contains the latest `main`, the PR title is a Conventional Commit (`feat(api): ...`), the template names the task (`task-6`), and no secret is in the history (gitleaks). The full list, and what needs an admin or the team's agreement: `backlog/docs/doc-1 - How-we-work.md`, "What the repo checks, and what it can't".

## Things NOT to do

- Don't commit `.env` files.
- Don't add Husky / lint-staged / pre-commit hooks. Quality gates live in CI.
- Don't define DTOs in `apps/api` or `apps/web` — put them in `packages/contracts`.
- Don't access Prisma directly from controllers — go through a service that uses `PrismaService`.
- Don't query tenant-scoped models outside `prisma.forWorkspace(...)` (see "Tenancy and permissions").
- Don't hand-edit files under `apps/web/components/ui/`.
- Don't edit the SQL Prisma generated; only append raw SQL it cannot express (see Prisma above).
- Don't run `prisma migrate dev` without `--name` in scripts — it prompts and will hang.
