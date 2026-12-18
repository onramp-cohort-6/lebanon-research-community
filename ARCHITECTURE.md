# Architecture

The product, the tenant model and the privacy rules are described in [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md). Code conventions are in [`AGENTS.md`](AGENTS.md). Proposed schema changes are in [`docs/schema-review.md`](docs/schema-review.md).

## Local runtime

| Service    | How it runs                                               | Port (host) |
| :--------- | :-------------------------------------------------------- | :---------- |
| `postgres` | `pgvector/pgvector:pg18`                                  | 5433        |
| `redis`    | `redis:8`                                                 | 6380        |
| `mailpit`  | `axllent/mailpit:v1`                                      | 8025, 1025  |
| `storage`  | `rustfs/rustfs:1.0.7` (S3-compatible, pinned by digest)   | 9000, 9001  |
| `migrate`  | api image, one-shot (`app` profile)                       | –           |
| `api`      | `apps/api/Dockerfile`, NestJS (`app` profile)             | 3001        |
| `web`      | `apps/web/Dockerfile`, Next.js standalone (`app` profile) | 3000        |

## Organizations and units

Organizations (universities, companies, research centres) are public identities, not tenants. Their faculties, schools, departments and divisions are `OrganizationUnit` rows: parts of one organization that nest up to four levels. An organization admin can be scoped to a unit, and the scope covers everything below it. Units can post, verify achievements and house labs. Separately, `Organization.parentId` links one real organization under another (a subsidiary under its holding company); a child organization keeps its own admins, units and name. Full rules: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §8.

## Identity and sign-up

There are no global roles. `User.isPlatformAdmin` covers platform moderation, `OrganizationAdmin` rows give rights over one institution or unit, and workspace roles live on `Membership`. Sign-in is a magic link that also signs people up: a link for an unknown address carries the email, and the account is created only when the link is used. New accounts land on `/welcome` and save a name, headline and optional primary affiliation through `PATCH /me`; no workspace is created (a user's own papers are reading lists). Magic-link requests are limited in Redis to 3 per address per 15 minutes and 20 per IP per hour.

## Achievements

A researcher logs an achievement (`POST /achievements`), lists it (`GET /achievements/mine`), edits it (`PATCH /achievements/:id`) and deletes it (`DELETE /achievements/:id`). Naming an institution does not ask it: the owner asks with `POST /achievements/:id/request-verification` and can take the request back with `POST /achievements/:id/withdraw`. Admins of that institution, or of the unit asked, read `GET /achievements/verification-queue` and decide with `PATCH /achievements/:id/review`; every decision writes an `audit_log` row. The status moves are in `apps/api/src/achievements/achievement-status.ts`; the full endpoint table is in [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §7.1.

## Files

Avatars, post attachments and paper PDFs live in one private S3-compatible bucket (RustFS locally, Cloudflare R2 in production), with one `stored_file` row per object. Browsers upload straight to a signed PUT URL and the API never handles the bytes; the API then checks the object's size and first bytes before marking it READY. Reads go through `GET /files/:id/content`, which checks access and redirects to a signed link. An hourly BullMQ job deletes abandoned uploads. Full flow and rules: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §11.

## AI provider

Every model call goes through `AiService` in `apps/api/src/ai/` (`embed` and `streamChat`), which writes one `ai_run` row per call with counts, cost and latency, never the prompt or the response. The provider is Google Gemini: `gemini-3.5-flash-lite` writes answers and `gemini-embedding-001` turns text into vectors of 1,536 numbers (the column type of `PaperChunk.embedding`, task-20). The models are code constants in `ai.constants.ts`, not settings, because a new embedding model means re-embedding every chunk. `GEMINI_API_KEY` is required only in production; without it the API uses a fake provider (no network, no cost), so laptops and CI need no key and no test calls Gemini. The key belongs to a Google project used by CedarScholar alone, with a $20 monthly spend cap that stops calls when reached.

**Batch calls where you can, to save cost.** `embed` takes a list: give it every text a job has (a paper's chunks, a set of queries) in one call, which sends up to 100 per request, instead of one call per text. Background work that no one is watching (the embedding worker, digests, recommendations, cached summaries) should go through the Gemini Batch API, which costs half the normal price and answers within hours; it is task-64. Live answers a user is reading stream through `streamChat`.

What leaves our system: the text of each request (a passage, a question, the passages an answer is built from) goes to Google's Gemini API on the paid tier, which does not use it to train models. Nothing else is sent: no user ids, emails or workspace names. Prompts and answers are not logged on our side.

## MCP server (cut 2026-12-13, task-63)

Cut from scope after Chris's ERD audit; the plan below is kept for reference if it comes back as a new task with its own migration. An `mcp` module in the NestJS API serves `POST /mcp` (Streamable HTTP, official TypeScript SDK) so a user's own assistant can search and read their library. Clients sign in with OAuth (PKCE, codes in Redis, hashed tokens in `private.McpToken`). Every tool call checks the client, the tool switch, the workspace grant and the admin block, is rate-limited at 60 per minute per client, and writes an `AuditLog` row without content. Tools call the same services as the REST API, so tenant filters exist once. Full plan and build order: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §9. The shadcn MCP server in `.mcp.json` is a development tool and unrelated.

## Decision Log

- 2026-12-05 — Web screens use `packages/contracts` shapes with an in-browser mock API (`NEXT_PUBLIC_API_MOCKS`) until each endpoint ships — the frontend and API can be built in parallel against one contract; auth is never mocked.
- 2026-12-05 — Signature UI element: mono "provenance marks" for verified achievements, AI citations, drafts and cached AI output — the product's promise is traceability, so every checkable claim looks the same.
- 2026-12-05 — Private workspace pages live under `/w/[slug]`; public club cards under `/clubs/[slug]` — mirrors the public/private split in PROJECT_CONTEXT §5.
- 2026-12-05 — App containers sit behind the compose `app` profile — `npm run setup` and CI keep starting only the backing services.
- 2026-12-05 — Postgres image switched to `pgvector/pgvector:pg18` — same Postgres 18, extension available for paper embeddings (week 3); existing volumes stay compatible.
- 2026-12-05 — The api container runs with `NODE_ENV=development` locally — the mail service only sends to Mailpit outside production.
- 2026-12-05 — Frontend redesign: top-bar shell + floating mobile tab bar replace the sidebar — content-first feed layout, more room on phones.
- 2026-12-05 — Public paper feed (`/papers`, likes, threaded comments, upvotes) is separate from workspace papers — public social layer never exposes private workspace text or AI answers; a paper links to the viewer's workspace copies for private AI reading.
- 2026-12-05 — Personal collections (`/me/collections`, one undeletable "Saved" default) are user-scoped, not workspace-scoped — saving is personal; sharing happens through workspaces.
- 2026-12-05 — Generated SVG covers (seeded by paper id + topic palette) instead of images — distinctive visuals with zero storage or licensing cost.
- 2026-12-05 — Light/dark theme via CSS-variable tokens + next-themes — one set of utility classes works in both modes.
- 2026-12-05 — The feed is made of `Post`s (PROJECT_CONTEXT §4.7); a paper is one possible attachment, alongside a session or an achievement — one comment, reaction and save system instead of separate ones for papers and posts.
- 2026-12-05 — Post visibility is `PUBLIC` or `WORKSPACE`; a workspace post returns 404 to non-members and has no share action — club-only posts must never leave the club.
- 2026-12-05 — Paper "collections" are personal reading lists; saving a post is a separate `SavedPost` — matches the spec's tables and keeps the two ideas distinct.
- 2026-12-05 — Visual palette reduced to ink + one cedar accent (no per-topic colours, emoji or gradients; covers are monochrome) — calmer, more formal look.
- 2026-12-06 — Public papers get cached AI explanations in four modes (`GET /papers/:id/ai/:mode`), shared by every reader; free-form questions stay workspace-only — one generation per paper and mode keeps cost flat, and private questions never touch public pages.
- 2026-12-06 — Plain-words paper search is a separate `POST /papers/semantic-search` that returns a reason per match — it costs an embedding per call, so it runs on demand rather than on every keystroke.
- 2026-12-06 — Weekly digest (`/me/digest`) and recommendations (`/me/recommendations`) cite their sources (post ids, a reason line) — AI text is always traceable, matching the provenance marks.
- 2026-12-06 — Root uses `overflow-x: clip`, not `hidden` — `hidden` turns the root into a scroll container and silently disables `position: sticky`.
- 2026-12-06 — AI output uses one of three storage patterns: shared cache, per-user job result, or not stored (see `docs/DATABASE_DESIGN.md` §1) — cost stays flat for shared outputs, and text the user copies at once never needs a table.
- 2026-12-06 — Every model call writes an `AiRun` metering row with token counts and cost, never the prompt or response — quotas and cost reports work without storing private research text.
- 2026-12-06 — Public paper AI is cached in `PublicPaperSummary`, separate from the workspace `PaperSummary` — the public table needs no RLS and can never contain text from a private copy.
- 2026-12-06 — "Ask the library" reuses `PaperChat` with `scope = LIBRARY` and per-citation `workspacePaperId` — one chat model for both kinds of question; retrieval still filters by `workspaceId`.
- 2026-12-06 — CV text for achievement extraction is processed in memory and never stored; extracted rows are marked `source = AI_EXTRACTED` — the most personal input in the product leaves no copy.
- 2026-12-06 — The verification queue is its own page (`/verification`), shown only to institution admins and decided by a 403 from `GET /achievements/verification-queue` — it is a separate job from keeping your own ledger, and a 403 keeps the rule ("only an admin of the named institution verifies") in the API rather than in the UI.
- 2026-12-06 — The queue lists waiting entries oldest first and keeps a Verified/Rejected history with who decided — first-come order is fair to researchers, and named decisions make verification accountable.
- 2026-12-06 — Faculties, schools, departments and divisions are nested `OrganizationUnit`s (`parentId`, max depth 3), not child organizations — a unit has no identity outside its organization, and one organization stays the single body people search, follow and get verified by.
- 2026-12-06 — Unit references are composite foreign keys `(unitId, organizationId)` — the database itself stops a unit of one organization being attached to another.
- 2026-12-06 — `OrganizationAdmin.unitId` scopes an admin to a unit and everything below it; null means the whole organization — a faculty can run its own posts and verification without university-wide rights.
- 2026-12-06 — Unit trees use `parentId` and recursive SQL, no closure table or `ltree` — trees are at most four levels and tens of rows; trigger to revisit: subtree queries showing in slow-query logs.
- 2026-12-06 — The MCP server is a module in the API, not a separate service — tools reuse the REST services and their tenant filters, and the stateless API already scales.
- 2026-12-06 — MCP sign-in is OAuth with PKCE; authorization codes live in Redis for 60 seconds and tokens are stored only as SHA-256 hashes in `private.McpToken` — no API keys in assistant config files, and a database leak exposes no usable token.
- 2026-12-06 — A lab admin blocks external AI tools with `Workspace.externalAiBlocked`, replacing `McpWorkspaceGrant.blockedByAdmin` — one switch per workspace instead of editing every member's grant, and a block always wins over a grant.
- 2026-12-06 — MCP tool calls write `AuditLog` rows with ids, tool, status and duration, never arguments or results — calls are traceable without copying private research text into logs.
- 2026-12-06 — Faculties and departments stay `OrganizationUnit`s; a one-table organization tree was tried and reverted — organizations and units have different rules (platform approval versus admin-created), different data and different visibility, and one table would make every organization list filter out the parts.
- 2026-12-06 — `Organization.parentId` links real organizations (max three levels), and the parent's admins get no rights over a child — a subsidiary or separately accredited institute keeps its own identity, admins and verifications, while still showing where it belongs.
- 2026-12-06 — Database names are singular snake_case through Prisma `@map`/`@@map`, and `User` maps to `user_account` — Postgres convention, unquoted SQL in raw migrations and RLS policies, and `user` is a reserved word.
- 2026-12-06 — Primary keys are UUIDv7 (`@default(uuid(7))`, Postgres 18 `uuidv7()`) instead of random v4 — keeps UUIDs as AGENTS.md requires while inserts stay at the end of B-tree indexes on fast-growing tables.
- 2026-12-06 — Every timestamp is `timestamptz` (`@db.Timestamptz(3)`) — Prisma's default `DateTime` drops the time zone, which breaks session times and relative dates outside Beirut.
- 2026-12-06 — Lists that will grow (AI features, summary kinds, unit kinds) are `text` plus a `CHECK`, with the Zod enum in contracts as the type; Postgres enums only for short stable statuses — enum values cannot be removed or renamed.
- 2026-12-06 — Rules stated in comments (one post author, workspace posts need a workspace, one attachment) become `CHECK` constraints — the database rejects bad rows even when a code path forgets.
- 2026-12-06 — The feed pages with a `(created_at, id)` cursor over two partial indexes (public posts, club posts) merged with `UNION ALL` — each half is an index range scan, and `OFFSET` slows down with depth.
- 2026-12-06 — No like or comment counter columns on `post`; counts are computed per page and "Top" ranks within its time window — counters turn popular posts into hot rows with lock waits and vacuum churn; trigger to revisit: the ranking query in slow-query logs.
- 2026-12-06 — Emails are unique on `lower(email)` and lowercased at the boundary, without `citext` — one account per address regardless of case, with no extension type.
- 2026-12-06 — Append-only tables (`ai_run`, `audit_log`, `notification`) get retention jobs that delete in batches, and monthly partitioning only past about 10 million rows or 50 GB — partitioning is a maintenance tool with a migration cost, so it waits for its trigger.
- 2026-12-06 — The starter's global roles (`SUPER_ADMIN`, `ORG_ADMIN`, `MEMBER`) and `User.organizationId` are removed; `User.isPlatformAdmin` replaces the super admin and `@PlatformAdmin()` replaces `@Roles` — people belong to many workspaces and institutions with different rights in each, so a single role per user cannot describe them.
- 2026-12-06 — The starter's tenant `Organization` becomes the public institution (kind, short name, status kept for "add my institution" requests, `requestedById` no longer unique) — one institution table instead of a tenant table nobody uses plus a second institution table.
- 2026-12-06 — `UserProfile` is replaced by `ResearcherProfile`; date of birth, phone and street address are dropped — the product never shows them, and personal data it does not store cannot leak.
- 2026-12-06 — Self sign-up: magic links carry `email` with a nullable `userId`, and the account is created on verify, not on request — requesting a link never writes a user row, so typos and probes leave no accounts, and the response is the same for known and unknown addresses.
- 2026-12-06 — Magic-link requests are rate-limited with Redis fixed windows (3 per address per 15 min, 20 per IP per hour) in a small `RateLimitService`, not `@nestjs/throttler` — Redis is already in the stack, limits must be shared across API instances, and the key is the address as well as the IP; trigger to revisit: a second endpoint family needing limits.
- 2026-12-06 — Accounts finish a first-visit form (`/welcome`, `PATCH /me`) before any other page, tracked by `User.onboardedAt` — posts and profiles need a real name, and a timestamp also records when the account became active.
- 2026-12-06 — Session cookie renamed to `cedarscholar_session` and mail sender to `MAIL_FROM` (default `no-reply@cedarscholar.local`) — product branding; existing dev sessions end once.
- 2026-12-06 — Raw SQL Prisma cannot express is appended to the generated migration, and "unique with NULL as a value" is written as two partial unique indexes instead of `NULLS NOT DISTINCT` — Prisma ignores partial indexes when diffing but would drop `NULLS NOT DISTINCT` ones in the next migration.
- 2026-12-06 — Seeded institutions that the mock API also uses get fixed UUIDs matching `apps/web/lib/mock-api/fixtures.ts`, and the mocked `GET /institutions` is removed — the real endpoint now serves pickers while mocked achievements and the verification queue still point at real rows.
- 2026-12-06 — Compose project and database names stay `bootcamp-starter` / `bootcamp_starter` for now — renaming them creates new Docker volumes and breaks every existing checkout's `.env`; trigger to revisit: the first shared staging environment.
- 2026-12-07 — Files go to S3-compatible object storage, Cloudflare R2 in production — app servers stay stateless (no local disk), and R2 has no egress fees for PDFs read many times.
- 2026-12-07 — Local storage is RustFS (Apache-2.0), pinned by digest — MinIO no longer publishes community Docker images; any S3-compatible server works because the API only uses the S3 API.
- 2026-12-07 — Browsers upload straight to presigned PUT URLs with the content type and length signed; the API only issues URLs and checks results — large PDFs never tie up API memory or request time.
- 2026-12-07 — An upload becomes READY only after the API checks the object's size and its first bytes against the declared type; SVG and HTML are never accepted — the browser's Content-Type is a claim, and a file that a browser would run as a page must never be served from our links.
- 2026-12-07 — One `stored_file` table for every purpose, with `purpose` as text + CHECK and per-purpose limits in `packages/contracts` — one upload flow and one cleanup job instead of a table and endpoint per kind of file.
- 2026-12-07 — The bucket stays private; `GET /files/:id/content` checks access and redirects to a 15-minute signed link — every read follows the same rules as the data that owns the file (post visibility, workspace membership).
- 2026-12-07 — Abandoned uploads and unused avatars are deleted by an hourly BullMQ job scheduler instead of a bucket lifecycle rule — the job deletes the row and the object together, and works the same on RustFS and R2.
- 2026-12-07 — No image resizing, malware scanning or CDN yet — each waits for its trigger, listed in `docs/DATABASE_DESIGN.md` §11.
- 2026-12-07 — Every Docker service except the one-shot `migrate` uses `restart: unless-stopped`, and storage has a healthcheck the API waits on — after a Docker or machine restart the stack comes back by itself, and the API never starts before storage answers.
- 2026-12-07 — Rate-limited requests answer 429 with a `Retry-After` header (a `TooManyRequestsException` plus a global filter), and the same seconds in the body — clients and proxies read the standard header; the web app shows the body's message.
- 2026-12-07 — Docker images are pinned by tag and digest and updated on purpose (README, "Updating images") — a tag can be moved to another image; the trade-off is that security fixes need a monthly update PR.
- 2026-12-07 — Every compose service has a `mem_limit`, a few times its normal use — limits belong at run time, and a leak should stop one container, not the machine. No CPU limits yet: nothing competes for CPU on a dev box.
- 2026-12-07 — `pg_stat_statements` is preloaded and created by migration; indexes are added preventively or on its evidence, ranked by total time — evidence over guessing, per the database performance handbook.
- 2026-12-07 — Every migration starts with `SET lock_timeout = '5s'`, the one line allowed above Prisma's SQL — a blocked DDL statement must fail fast instead of queueing all traffic behind it.
- 2026-12-07 — Lists that grow page with a `(created_at, id)` keyset cursor; `OFFSET` only on small admin lists — offset pages slow down and drift as rows arrive.
- 2026-12-12: `Workspace` is built with every column later tasks need (settings, AI quota, MCP block, rating counters): the tenant root is changed once, not by every feature.
- 2026-12-12: A personal workspace is tied to its user by a unique `personalUserId` (cascade on account deletion), separate from `founderId` (set null): one personal workspace per user without a partial index, and a club outlives its founder's account.
- 2026-12-14: An achievement starts `SELF_REPORTED` even when it names an institution; the owner asks for verification as a separate step (`POST /achievements/:id/request-verification`), and can withdraw a request still waiting: naming where you did the work is not the same as asking that institution's admins to check it.
- 2026-12-14: Editing an achievement that was already asked (pending, verified or rejected) sends it back to `PENDING`: a verified mark always describes the entry as it was checked. The decision history lives in `audit_log`, not on the row.
- 2026-12-14: A unit admin sees and decides only the achievements asked of their own unit, not the units below it; an organization-wide admin covers the whole organization. Nested unit scope can come later without a schema change.
- 2026-12-14: Audit rows for verification decisions carry no `workspaceId`: verification belongs to an institution, not a tenant. `Achievement` has no `workspaceId` either: a researcher's record is public, not private workspace data.
- 2026-12-12: The member count is counted from `membership`, not stored on `Workspace`: the primary key leads with `workspace_id`, so the count is an index scan, and no counter has to follow every join and leave.
- 2026-12-13: Descoped after Chris's ERD audit (task-63): the `PERSONAL` workspace kind is dropped, so workspaces are clubs and labs only, and a user's own papers are reading lists (user-scoped, as decided 2026-12-05); the two modelled the same thing twice. Supersedes the 2026-12-12 personal workspace entry.
- 2026-12-13: MCP is cut from scope (task-63) and `Workspace.externalAiBlocked` is dropped: nothing reads it, and a later migration can add it back if MCP returns. The 2026-12-06 MCP entries stand only as the plan for that case.
- 2026-12-14: Google Gemini is the one AI provider, for both embeddings and answers: one key and one bill, and the team already runs it in an account that is set up. DeepSeek was considered and rejected: it offers chat models only, so search would have needed a second company.
- 2026-12-14: Embeddings have 1,536 dimensions, the size of the course's reference model (RAG Handbook §5.2). 3,072 was ruled out because pgvector's HNSW index takes at most 2,000; 768 was the cheaper alternative. The dimension is part of the column type, so it is fixed now.
- 2026-12-14: `gemini-3.5-flash-lite` for answers ($0.30 in, $2.50 out per million tokens) and `gemini-embedding-001` for search ($0.15 per million), for cost and results good enough for the first tests. Rejected for now: `gemini-3.8-flash` (its price doubles on Jan 1, 2027) and `gemini-embedding-2` ($0.20). We move to a stronger model only if the first tests show these are not strong enough; a new embedding model means re-embedding every stored chunk. Prices read Dec 14, 2026.
- 2026-12-14: `GEMINI_API_KEY` is required only in production: every teammate's setup and CI keep working without a key, on the fake provider. A missing key on a laptop shows only when an AI feature is used, and the startup log says which provider runs.
- 2026-12-14: Every model call writes its `ai_run` row inside `AiService`, so no feature can skip metering; a failed write is logged and never breaks the answer. A request the provider rejects records zero tokens and zero cost, since it is not billed; embedding batches that succeeded before a failure, and answer text already streamed, are kept. The fake provider's rows are labelled `fake:<model>` and cost zero, and a row whose user or workspace was deleted during the call is kept without that one only, as `SetNull` would after the insert.
- 2026-12-17: `AiService` refuses a call inside a workspace with 429 once the workspace has made `Workspace.aiMonthlyLimit` successful calls this calendar month (UTC), counted from `ai_run`, before the provider is called and without writing a row. Calls outside a workspace (scheduled jobs) have no monthly quota. Gemini calls time out after 60 seconds and retry 408, 429 and 5xx twice with backoff and jitter, only before an answer starts streaming (the SDK's retry options).
