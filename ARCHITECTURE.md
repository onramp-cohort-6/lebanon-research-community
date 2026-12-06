# Architecture

The product, the tenant model and the privacy rules are described in [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md). Code conventions are in [`AGENTS.md`](AGENTS.md). Proposed schema changes are in [`docs/schema-review.md`](docs/schema-review.md).

## Local runtime

| Service    | How it runs                                               | Port (host) |
| :--------- | :-------------------------------------------------------- | :---------- |
| `postgres` | `pgvector/pgvector:pg18`                                  | 5433        |
| `redis`    | `redis:8`                                                 | 6380        |
| `mailpit`  | `axllent/mailpit:v1`                                      | 8025, 1025  |
| `migrate`  | api image, one-shot (`app` profile)                       | –           |
| `api`      | `apps/api/Dockerfile`, NestJS (`app` profile)             | 3001        |
| `web`      | `apps/web/Dockerfile`, Next.js standalone (`app` profile) | 3000        |

## Organization tree

Organizations (universities, companies, research centres) are public identities, not tenants. They form a tree in one self-referencing `Organization` table. A child flagged `isPartOfParent` (a faculty, school, department or division) is part of its parent and is shown with it, as in "Dept. of Computer Science · FAS · AUB". A child without the flag is an organization in its own right under another, such as a subsidiary. An admin manages their node and every part below it; the walk stops at a node that is its own organization. Any node can post, verify achievements and house labs. Full rules: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §8.

## MCP server (planned, stretch)

An `mcp` module in the NestJS API serves `POST /mcp` (Streamable HTTP, official TypeScript SDK) so a user's own assistant can search and read their library. Clients sign in with OAuth (PKCE, codes in Redis, hashed tokens in `private.McpToken`). Every tool call checks the client, the tool switch, the workspace grant and the admin block, is rate-limited at 60 per minute per client, and writes an `AuditLog` row without content. Tools call the same services as the REST API, so tenant filters exist once. Full plan and build order: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §9. The shadcn MCP server in `.mcp.json` is a development tool and unrelated.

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
- 2026-12-06 — The MCP server is a module in the API, not a separate service — tools reuse the REST services and their tenant filters, and the stateless API already scales.
- 2026-12-06 — MCP sign-in is OAuth with PKCE; authorization codes live in Redis for 60 seconds and tokens are stored only as SHA-256 hashes in `private.McpToken` — no API keys in assistant config files, and a database leak exposes no usable token.
- 2026-12-06 — A lab admin blocks external AI tools with `Workspace.externalAiBlocked`, replacing `McpWorkspaceGrant.blockedByAdmin` — one switch per workspace instead of editing every member's grant, and a block always wins over a grant.
- 2026-12-06 — MCP tool calls write `AuditLog` rows with ids, tool, status and duration, never arguments or results — calls are traceable without copying private research text into logs.
- 2026-12-06 — Organizations form one tree (`Organization.parentId`, max depth 5), and the spec's `OrganizationUnit` table is folded into it — one table and one rule set cover every level, and any node can post, verify and house labs.
- 2026-12-06 — `isPartOfParent` marks faculties, schools, departments and divisions as parts of their parent rather than separate organizations — they are shown with their parent's name, listed on its page, and managed by its admins; nodes without the flag (subsidiaries) keep their own identity and admins.
- 2026-12-06 — Admin rights flow down through part-of links only and stop at a node that is its own organization — a university admin manages its faculties, but a holding company's admin does not run its subsidiaries.
- 2026-12-06 — The tree uses `parentId` and recursive SQL, no closure table or `ltree` — at most six levels and tens of nodes per organization; trigger to revisit: subtree queries showing in slow-query logs.
