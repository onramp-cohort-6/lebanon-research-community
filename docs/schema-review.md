# Schema review: changes before the first CedarScholar migration

Review of the data model in `PROJECT_CONTEXT.md` §5–6 against the starter (Prisma 7, PostgreSQL 18) and the team's 5-week scope. Nothing here is migrated yet; each item is a proposal for the team to accept or reject. Accepted items go in the Decision Log in `ARCHITECTURE.md`.

The frontend already uses the shapes in `packages/contracts` (`workspaces/`, `papers/`, `ai/`, `researchers/`, `achievements/`), so the API can implement against them directly.

## Must decide in week 1

### 1. RLS does nothing while the app connects as `postgres`

Superusers and table owners bypass row-level security. The starter's `DATABASE_URL` is the `postgres` superuser, so every policy we write would be skipped silently and the isolation tests would pass for the wrong reason.

- Create a non-owner `cedar_app` role for the API and workers. Keep `postgres` (the owner) for migrations only.
- Use `ALTER TABLE ... FORCE ROW LEVEL SECURITY` on tenant tables.
- With Prisma, `SET LOCAL` only lasts inside a transaction. Every scoped request therefore needs an interactive `$transaction` that first runs `select set_config('app.workspace_id', $1, true)`. Wrap this in one Prisma client extension (`forWorkspace(workspaceId, userId)`) so no feature code calls `set_config` by hand.
- **Recommendation:** scoped repositories are the primary guard from week 1. Add RLS as defence in depth on the high-risk tables first: `WorkspacePaper`, `PaperChunk`, `PaperSummary`, `PaperNote`, `PaperChat`, `ChatMessage`. Run the isolation test suite as `cedar_app`, never as `postgres`.

### 2. The "never hand-edit migration SQL" rule conflicts with the design

Prisma cannot express several things the design depends on: `vector` columns and HNSW indexes, generated `tsvector` columns with GIN indexes, `CHECK` constraints, partial unique indexes, expression indexes, RLS policies and materialized views.

- **Proposal:** amend `AGENTS.md`. Generate with `npm run db:migrate -- --name <change> --create-only`, append the raw SQL for those features only to the generated file, then apply it. Raw SQL in a migration needs a reviewer's approval in the PR.
- Model those columns as `Unsupported("vector(1024)")` / `Unsupported("tsvector")` in `schema.prisma`, so Prisma does not try to drop them on the next diff.

### 3. Every private table carries `workspaceId`, including derived ones

Rule 5.1 says every private table carries `workspace_id`, but several keys in §6 omit it: `PaperRating (workspace_paper_id, user_id)`, `PaperSummary`, `PaperNote`, `ChatMessage`, `ChatCitation` and `CollectionPaper`. Denormalise `workspaceId` onto all of them. Then:

- RLS policies are a simple column check, with no join to `WorkspacePaper`.
- `workspaceId` can lead every composite index, as §6 already requires.
- A bug that joins the wrong parent still cannot cross tenants.

### 4. Use a UUID `id` with a composite unique, not composite primary keys

`AGENTS.md` requires `@id @default(uuid())`. For `ClubRating` and `PaperRating`, keep a UUID `id` and add `@@unique([workspaceId, userId])` / `@@unique([workspacePaperId, userId])`. Upserts work the same way.

## Simplifications

### 5. Connection: canonical pair columns instead of a LEAST/GREATEST index

Replace the expression index with three columns: `userLowId`, `userHighId` (the two ids sorted) and `requesterId`. Add `@@unique([userLowId, userHighId])`, which Prisma can express, plus a raw-SQL `CHECK (userLowId < userHighId)`. That one unique blocks self-connections, duplicate connections and requests in both directions, and the service layer stays simple.

### 6. Bayesian ranking: counters, not a materialized view

Running `REFRESH MATERIALIZED VIEW` on every rating write is heavy, and it serialises concurrent raters. Instead:

- Store `ratingCount`, `ratingSum` and `rankScore` on `Workspace`. Update them in the same transaction as the `ClubRating` upsert.
- Recompute the platform average `C` nightly, with the institution leaderboard job. Then rewrite every `rankScore` in one `UPDATE`.
- The directory sorts on an index on `(kind, rankScore DESC)`, with no view to refresh. The frontend already shows `score` and `platformAverage` from `GET /clubs`.

Keep the materialized view for `institution_leaderboard`, which is refreshed nightly anyway.

### 7. Retrieval for "Ask this paper" does not need HNSW

"Ask this paper" retrieves from one paper, about 50–150 chunks. An exact search, `WHERE workspace_paper_id = $1 ORDER BY embedding <=> $2 LIMIT 8`, on a btree index over `(workspace_id, workspace_paper_id)` is fast and exact.

HNSW with a `workspace_id` filter post-filters its candidates, so a small workspace can get back fewer than _k_ results. Add the HNSW index only when workspace-wide semantic search ships. Turn on pgvector 0.8 iterative scans (`SET hnsw.iterative_scan = relaxed_order`) at the same time. _Update (task-21): workspace search shipped as an exact comparison within the club instead; the measurements are in ARCHITECTURE.md, Decision Log, 2026-12-21._

Future trigger: semantic search across a workspace's whole library.

### 8. Fix the embedding dimension and record the model

Pick the embedding model in week 1, because the dimension is part of the column type. Anthropic does not offer an embeddings model; Voyage AI (`voyage-3.5`, 1024 dims) is the usual pairing. Add an `embeddingModel` column on `PaperChunk`, so a model change re-embeds only stale rows.

### 9. The AI cache key must include the model, and prevent double generation

- Change the key to `PaperSummary UNIQUE(workspacePaperId, mode, promptVersion, model)`.
- Add `status` (`GENERATING | READY | FAILED`). The first request inserts a `GENERATING` row with `ON CONFLICT DO NOTHING`. If the insert returns nothing, someone else is already generating, so subscribe instead of calling the model twice. This stops a dogpile when ten members open a new paper at once.

### 10. Paper deduplication

Put `@unique` on `Paper.doi` and `Paper.arxivId`. PostgreSQL unique indexes allow many NULLs, so this needs no partial index. Store DOIs lower-cased and arXiv ids without a version suffix.

## Scope

42 tables is a lot for 3 people in 5 weeks. Migrate only what the current slice uses:

| Week    | Tables                                                                                                                                                |
| :------ | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1       | `User` (+ `isPlatformAdmin`), `ResearcherProfile`, `Organization`, `OrganizationUnit`, `OrganizationAdmin`, `Affiliation`, `Workspace`, `Membership`  |
| 2       | `Connection`, `Achievement`, `JoinRequest`, `Invitation`, `ClubRating`, `ClubSession`, `Topic`, `Subtopic`, `WorkspaceSubtopic`, `ResearcherInterest` |
| 3       | `Paper`, `PaperAuthor`, `WorkspacePaper`, `PaperChunk`, `PaperSummary`, `PaperRating`, `PaperNote`, `Collection`, `CollectionPaper`                   |
| 4       | `PaperChat`, `ChatMessage`, `ChatCitation`, `Notification`, `AuditLog`                                                                                |
| Stretch | `Post*`, `SavedPost`, `RecommendationFeedback`, `Mcp*`, `SessionAttendee`                                                                             |

Adding a table later is a normal additive migration. A table migrated before it has a feature is a design guess that someone has to maintain.
