# Database design: what the frontend needs

This extends the data model in `PROJECT_CONTEXT.md` §6 (42 tables) with the tables and columns the current frontend relies on. Every shape referenced here already exists as a Zod schema in `packages/contracts`. Nothing is migrated yet: this is the plan the backend implements against. Read `docs/schema-review.md` first; its rules (scoped repositories, `workspaceId` on every private table, raw SQL for pgvector and partial indexes) apply to everything below, and so do the Postgres conventions in §10 (snake_case names, `timestamptz`, UUIDv7 keys, CHECK constraints and the index list).

**Totals:** 42 tables in the spec, plus 11 new ones, for 53 (`PaperRead` came with the home page, task-18; `StoredFile` and `PostAttachment`, for uploads, are described in §11). Twenty-two spec tables get new columns or constraints, and every table follows the conventions in §10. Organization units, their hierarchy and links between organizations are in §8; the MCP server plan is in §9; Postgres conventions, constraints, indexes and retention are in §10; files and attachments are in §11.

## 1. How AI output is stored

Every AI feature falls into one of three storage patterns. Choosing the pattern per feature keeps cost flat and keeps private text out of tables that don't need it.

| Pattern             | When                                                   | Features                                                                      | Stored where                                                           |
| :------------------ | :----------------------------------------------------- | :---------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| **Shared cache**    | The same output serves many readers                    | Public paper summaries and key terms, workspace paper summaries, session prep | One row per input and `promptVersion`; generated once, read many times |
| **Per-user result** | The output is personal and produced by a scheduled job | Weekly digest, paper recommendations, collaborator suggestions                | One row per user per period, written by a BullMQ job                   |
| **Not stored**      | The user copies, edits or discards the output at once  | Post writing help, type and topic suggestions, CV extraction                  | Nothing beyond the `AiRun` metering row                                |

Every model call, whatever its pattern, writes one `AiRun` row. That row drives quotas, cost reports and the "AI use this month" meter. **Prompts and responses are never stored in `AiRun`**, only counts, so the metering table holds no private research text.

## 2. New tables

### Metering

**`AiRun`** — one row per model call.

| Column                        | Type                                          | Notes                                                                                                                                  |
| :---------------------------- | :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                          | uuid PK (UUIDv7)                              |                                                                                                                                        |
| `feature`                     | text + `CHECK`                                | Same values as `ai-feature.schema.ts`; the list grows with every AI feature                                                            |
| `userId`                      | uuid FK → User, SetNull                       | Null for scheduled jobs                                                                                                                |
| `workspaceId`                 | uuid FK → Workspace, SetNull                  | Set for every call made inside a workspace; this is what the club quota counts. SetNull keeps cost history when a workspace is deleted |
| `model`, `promptVersion`      | text                                          | Lets a prompt change be traced to a cost or quality change                                                                             |
| `inputTokens`, `outputTokens` | int                                           |                                                                                                                                        |
| `costMicros`                  | bigint                                        | Cost in millionths of a dollar                                                                                                         |
| `latencyMs`                   | int                                           |                                                                                                                                        |
| `status`                      | enum `OK`, `ERROR`, `RATE_LIMITED`, `REFUSED` |                                                                                                                                        |
| `createdAt`                   | timestamptz                                   |                                                                                                                                        |

Indexes: `(workspaceId, createdAt)` for the monthly meter, `(userId, createdAt)`, `(feature, createdAt)`. Future trigger: partition by month once the table passes about 10 million rows (§10).

### Shared caches

**`PublicPaperSummary`** — AI reading help on the public paper page.

- Columns: `paperId` (FK → Paper, Cascade), `kind` (`SUMMARY`, `PLAIN_ENGLISH`, `TECHNICAL`, `GAPS`, `KEY_TERMS`), `promptVersion`, `content` jsonb (blocks with points and cited sections, or the list of terms), `model`, `generatedAt`.
- Key: `UNIQUE(paperId, kind, promptVersion)`.
- Kept separate from the spec's workspace `PaperSummary` on purpose. The public table has no `workspaceId` and no RLS, and it can never hold text from a private copy.

**`PaperSummary`** (task-22, built) — one AI reading mode of one club's paper. The row is the cache and the lock.

| Column                   | Type                                 | Notes                                                                                                                                                                                                        |
| :----------------------- | :----------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                     | uuid PK (UUIDv7)                     |                                                                                                                                                                                                              |
| `workspaceId`            | uuid                                 | Tenant column; part of the composite FK below                                                                                                                                                                |
| `workspacePaperId`       | uuid                                 | Composite FK `(workspace_id, workspace_paper_id)` → `workspace_paper(workspace_id, id)`, Cascade                                                                                                             |
| `mode`                   | text + `CHECK`                       | `SUMMARY`, `PLAIN_ENGLISH`, `TECHNICAL`, `GAPS`                                                                                                                                                              |
| `promptVersion`, `model` | text                                 | Both are part of the key: a new prompt or model is a new answer (schema-review §9)                                                                                                                           |
| `status`                 | text + `CHECK`, default `GENERATING` | `GENERATING`, `READY`, `FAILED`; a `READY` row has `blocks` (`paper_summary_ready_blocks_check`)                                                                                                             |
| `blocks`                 | jsonb, null until `READY`            | The contract's `blocks`: headings with points, each point with its checked citations                                                                                                                         |
| `failureReason`          | text, null                           | A short message for a person, set when `FAILED`                                                                                                                                                              |
| `createdAt`, `updatedAt` | timestamptz                          | `updatedAt` is touched every 15 s while generating: a `GENERATING` row untouched for 2 minutes is a crashed run, taken over under a new `id` (the id is the claim, so a slow earlier run cannot write to it) |

Key: `UNIQUE(workspacePaperId, mode, promptVersion, model)` (`paper_summary_cache_key`). Index `(workspaceId)`. Forced RLS with the plain tenant policy `paper_summary_member`. One request claims the row (`INSERT ... ON CONFLICT DO NOTHING`, or a conditional `UPDATE` of a `FAILED` or stale row); the others wait for it, so a paper is read by the model once per mode.

**`PaperChat`, `ChatMessage`, `ChatCitation`** (task-27, built) — a member's saved conversation with one paper. Forced RLS with one policy each (`paper_chat_author`, `chat_message_author`, `chat_citation_author`): the row's `workspace_id` is the one in scope, its `user_id` is the caller and the caller is a member, so a chat is its author's only and a member who left the club loses it. Every row carries `workspaceId` and `userId` (the chat's author) so each policy is a plain column check.

| Table           | Columns                                                                                                                                                                                                                                                                                                                               | Keys and indexes                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :-------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `paper_chat`    | `id`, `workspaceId` (FK Workspace, Cascade), `userId` (FK User, Cascade), `scope` (`PAPER`, `LIBRARY`), `workspacePaperId` (null for `LIBRARY`), `title` (the first question cut at 80 characters on a word), `memory` (rolling summary of older turns), `memoryThroughMessageId`, `createdAt`, `updatedAt` (bumped by every message) | `UNIQUE(workspaceId, id)` (target of the messages' composite FK); composite FK `(workspace_id, workspace_paper_id)` → `workspace_paper`, Cascade; `CHECK paper_chat_scope_check` and `paper_chat_scope_paper_check`; index `(workspaceId, userId, workspacePaperId, updatedAt DESC)` for "my chats on this paper, newest first" (it leads with `workspace_id`, so no separate one), `(userId)`, `(workspaceId, workspacePaperId)` |
| `chat_message`  | `id`, `workspaceId`, `userId`, `chatId`, `role` (`USER`, `ASSISTANT`), `text` (the question, or the answer's points joined by blank lines: what the next prompt sends as history), `points` (jsonb, ASSISTANT only), `grounded` (ASSISTANT only: false is "No source found"), `status` (`READY`, `FAILED`), `createdAt`               | `UNIQUE(workspaceId, id)`; composite FK `(workspace_id, chat_id)` → `paper_chat`, Cascade; `CHECK` on `role` and `status`; index `(chatId, createdAt)`. A `FAILED` answer is kept so the chat shows it and is never sent back to the model                                                                                                                                                                                        |
| `chat_citation` | `id`, `workspaceId`, `userId`, `messageId`, `workspacePaperId`, `chunkId` (null once the chunk is re-made), `sectionNumber`, `paragraphId`, `position` (order within the message), `createdAt`                                                                                                                                        | Composite FKs `(workspace_id, message_id)` → `chat_message`, Cascade, and `(workspace_id, workspace_paper_id)` → `workspace_paper`, Cascade; `chunk_id` → `paper_chunk`, SetNull; indexes on `messageId`, `workspacePaperId`, `chunkId`                                                                                                                                                                                           |

**`PaperRead`** (task-18, built): when a member last opened a paper of a club, for "Continue reading" on their home page. One row per member and paper, updated each time, so it is not a history.

| Column             | Type        | Notes                                                                          |
| :----------------- | :---------- | :----------------------------------------------------------------------------- |
| `workspaceId`      | uuid        | FK Workspace, Cascade                                                          |
| `workspacePaperId` | uuid        | composite FK `(workspace_id, workspace_paper_id)` → `workspace_paper`, Cascade |
| `userId`           | uuid        | FK User, Cascade                                                               |
| `createdAt`        | timestamptz | First opened                                                                   |
| `lastReadAt`       | timestamptz | Last opened                                                                    |

Primary key `(workspaceId, workspacePaperId, userId)`, which also serves the composite FK; index `(userId, lastReadAt DESC)`. Forced RLS (`paper_read_select`, `_insert`, `_update`): only the member's own rows, while they are in the club. The club's admins do not see who read what.

Retrieval for a question is exact search over the paper's `paper_chunk` rows (`ORDER BY embedding <=> $vector LIMIT 8`, no vector index: schema-review §7), written as raw SQL that names `workspace_id` and `workspace_paper_id` itself.

**`PaperNote`** (task-31, built) — a member's note on a club's paper, or a reply to one.

- Columns: `id`, `workspaceId` (FK Workspace, Cascade), `workspacePaperId`, `userId` (the author, FK User, Cascade), `parentId` (null = top level), `visibility` (`PRIVATE`, `WORKSPACE`; a reply takes its parent's), `body`, `paragraphId` (the passage, a reader paragraph id such as `s2p3`; the page drops the link if re-indexing removed it), `pinnedAt`, `editedAt`, `deletedAt`, `createdAt`, `updatedAt`.
- Composite FKs, both Cascade: `(workspace_id, workspace_paper_id)` → `workspace_paper`, and `(workspace_id, workspace_paper_id, parent_id)` → `paper_note`, so a reply is on its parent's paper.
- Deleting blanks `body` and sets `deletedAt`; the row stays for its replies. Only removing the paper, the club or the author's account removes rows, and an author's account takes the replies to their notes with it.
- `UNIQUE(workspacePaperId)` where `pinnedAt` is set (`paper_note_one_pinned_key`): one pinned critique per paper. Indexes `(workspaceId, workspacePaperId, createdAt DESC, id DESC)` for the list, `(workspaceId, workspacePaperId, parentId)` for replies, `(userId)`.
- Forced RLS (`paper_note_read`, `paper_note_write`, `paper_note_change`): a private note is its author's only.

**`SessionPrep`** — questions and reading plan for a club session.

- Columns: `id`, `workspaceId`, `sessionId` (FK → ClubSession, Cascade), `promptVersion`, `overview` text, `questions` jsonb (`text` plus an optional cited section), `readingGuide` jsonb, `model`, `generatedAt`.
- Key: `UNIQUE(sessionId, promptVersion)`. Index `(workspaceId, sessionId)`. Tenant table: RLS applies.
- Regenerated when the session's focus paper changes.

### Per-user results

**`FeedDigest`**

- Columns: `id`, `userId` (Cascade), `periodStart` date, `basedOnPostCount`, `points` jsonb (`text` plus the `postIds` it cites), `model`, `generatedAt`.
- Key: `UNIQUE(userId, periodStart)`, so a job that runs twice writes nothing new. Rows older than 90 days are deleted.
- The job reads only posts the user may see: public posts, plus club posts from the user's own memberships.

**`Recommendation`** — "Papers for you".

- Columns: `userId`, `paperId`, `reason` text (shown in the UI as written), `score` double precision, `source` (`SIMILAR_TO_LIST`, `CLUB_ACTIVITY`, `CONNECTION_AUTHOR`, `TOPIC`), `generatedAt`.
- PK `(userId, paperId)`. Works with the spec's `RecommendationFeedback`; a dismissed paper is not suggested again.

**`CollaboratorSuggestion`**

- Columns: `userId`, `suggestedUserId`, `reason`, `sharedTopicIds` uuid[], `score`, `generatedAt`, `dismissedAt` (nullable).
- PK `(userId, suggestedUserId)`. `CHECK (userId <> suggestedUserId)`.
- Built only from public data: interests, verified achievements, public posts and public club memberships.

### Topics on posts

**`PostTopic`** — PK `(postId, topicId)`. Filled from the AI type and topic suggestion once the author accepts it, or picked by hand. It feeds the digest and the feed ranking.

## 3. Changes to spec tables

| Table                         | Change                                                                                                                                                                                                                                         | Why                                                                                                                                                                                                                                                                                         |
| :---------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Paper` (public catalog)      | Add `takeaway` text, `citationCount` int (nullable), and `embedding vector(1536)` with `embeddingModel` (task-111; no vector index: Meilisearch searches them)                                                                                 | Plain-words search, similar papers and recommendations run on the public catalog. They use one abstract-level vector per paper, never the private `PaperChunk` rows.                                                                                                                        |
| `ResearcherProfile`           | Add `embedding vector(1024)` with an HNSW index                                                                                                                                                                                                | Collaborator matching. Built from interests and verified achievements only.                                                                                                                                                                                                                 |
| `Workspace`                   | Add `aiMonthlyLimit` int, default 1000; `unitId` (nullable, same organization as `organizationId`). (`externalAiBlocked` was dropped with MCP, task-63.)                                                                                       | The club quota shown in the usage meter (hourly per-member limits stay in Redis). A lab can sit in a faculty or department (§8).                                                                                                                                                            |
| `PaperChat`                   | Add `scope` (`PAPER`, `LIBRARY`); `workspacePaperId` becomes nullable; `CHECK (scope = 'PAPER') = (workspacePaperId IS NOT NULL)`                                                                                                              | "Ask the library" is a chat across all of a club's papers, not just one.                                                                                                                                                                                                                    |
| `ChatCitation`                | Add `workspacePaperId`                                                                                                                                                                                                                         | In a library chat, the citations in one answer can point at different papers.                                                                                                                                                                                                               |
| `ChatMessage`                 | Add `grounded` boolean                                                                                                                                                                                                                         | Records answers where no passage was close enough. The UI labels these "No source found".                                                                                                                                                                                                   |
| `Post`                        | Add `aiAssisted` boolean; `authorUnitId` (nullable, requires `authorOrganizationId`, same organization); `CHECK`s: exactly one author, unit needs organization, workspace posts need a workspace, at most one attachment; partial feed indexes | Records when the author used AI writing help. A faculty or department posts as itself, shown as "Faculty of Arts and Sciences · AUB" (§8). The rules the diagram states in comments are enforced by the database, and the feed reads public and club posts through their own indexes (§10). |
| `Achievement`                 | Add `source` (`MANUAL`, `AI_EXTRACTED`), `submittedAt`, `reviewedById` (FK → User, SetNull), `reviewedAt` and `unitId` (nullable, the unit asked to verify); index `(organizationId, status, submittedAt)`                                     | `source` records entries filled from a CV; **the pasted CV text is never stored.** The review columns power the verification queue (oldest first) and its history (who decided, when). Each decision also writes an `AuditLog` row.                                                         |
| `Collection`                  | Partial unique index `(userId) WHERE isDefault`; `description`; `UNIQUE (userId, id)`                                                                                                                                                          | One default "Reading list" per user. Built (task-33), with forced RLS on `user_id`.                                                                                                                                                                                                         |
| `CollectionPaper`             | Add `userId` and `position`; composite FK `(userId, collectionId)`; forced RLS                                                                                                                                                                 | A row cannot point at another user's list; papers keep the order their owner chose.                                                                                                                                                                                                         |
| `OrganizationUnit`            | Add `parentId` (self FK, nullable), `kind`, `shortName`, `depth`; `UNIQUE (id, organizationId)`; parent must be in the same organization                                                                                                       | Faculties and departments are parts of one organization, not organizations of their own, and they nest (§8).                                                                                                                                                                                |
| `OrganizationAdmin`           | Add `unitId` (nullable: null means the whole organization); surrogate `id` PK; `UNIQUE NULLS NOT DISTINCT (organizationId, userId, unitId)`                                                                                                    | A dean's office can administer its faculty without administering the university (§8).                                                                                                                                                                                                       |
| `Organization`                | Add `parentId` (self FK, nullable, Restrict) and `depth`                                                                                                                                                                                       | Links one real organization under another, such as a subsidiary under its holding company or a campus under its university system. Faculties and departments stay units (§8).                                                                                                               |
| `Affiliation`                 | `unitId` gets a composite FK `(unitId, organizationId)`                                                                                                                                                                                        | A researcher's unit must belong to the organization of the same affiliation.                                                                                                                                                                                                                |
| `McpClient`                   | Add `oauthClientId` (unique), `redirectUris` text[], `lastUsedAt`                                                                                                                                                                              | The OAuth registration of a connected assistant (§9).                                                                                                                                                                                                                                       |
| `McpWorkspaceGrant`           | Drop `blockedByAdmin`; add `createdAt`; index `workspaceId`                                                                                                                                                                                    | Replaced by `Workspace.externalAiBlocked`: a lab admin should not have to edit every member's grant.                                                                                                                                                                                        |
| `AuditLog`                    | Add `mcpClientId` (nullable, SetNull)                                                                                                                                                                                                          | Records which assistant made a tool call.                                                                                                                                                                                                                                                   |
| `User`                        | Table name `user_account`; `UNIQUE (lower(email))`                                                                                                                                                                                             | `user` is reserved in Postgres; one account per email whatever the case (§10).                                                                                                                                                                                                              |
| `PostComment`, `PostReaction` | Add `createdAt`; index `userId`                                                                                                                                                                                                                | Ordering, and deleting a user without a table scan.                                                                                                                                                                                                                                         |
| `SavedPost`                   | Primary key becomes `(userId, postId)`; add `savedAt`                                                                                                                                                                                          | "My saved posts" filters by user and sorts by save time.                                                                                                                                                                                                                                    |
| `Notification`                | Add `createdAt`; indexes `(userId, createdAt DESC)` and `(userId) WHERE NOT read`                                                                                                                                                              | The list and the unread badge; read notifications are deleted after 90 days.                                                                                                                                                                                                                |
| `McpToolSetting`              | Add `createdAt`                                                                                                                                                                                                                                | When a tool was switched on.                                                                                                                                                                                                                                                                |

## 4. Endpoint to table map

AI endpoints, plus the verification queue that needed new columns. This is the original map: the contracts of the stretch endpoints (public paper AI, digest, recommendations, collaborators, post and achievement AI, session prep, library-wide ask) were removed with their screens in task-36.

| Endpoint                                 | Contract                                | Reads                                                                                                                                                | Writes                                                                                                |
| :--------------------------------------- | :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `GET /papers/:id/ai/:mode`               | `paper-summary.response`                | `PublicPaperSummary`                                                                                                                                 | `PublicPaperSummary` on a cache miss, `AiRun`                                                         |
| `GET /papers/:id/ai/terms`               | `key-term-list.response`                | `PublicPaperSummary` (kind `KEY_TERMS`)                                                                                                              | as above                                                                                              |
| `POST /papers/semantic-search`           | `paper-semantic-search.*`               | `Paper.embedding`                                                                                                                                    | `AiRun` (embedding call)                                                                              |
| `GET /me/digest`                         | `feed-digest.response`                  | `FeedDigest`                                                                                                                                         | (job) `FeedDigest`, `AiRun`                                                                           |
| `GET /me/recommendations`                | `recommendation-list.response`          | `Recommendation`, `Paper`                                                                                                                            | (job) `Recommendation`                                                                                |
| `GET /me/collaborators`                  | `collaborator-suggestion-list.response` | `CollaboratorSuggestion`, `ResearcherProfile`                                                                                                        | (job) `CollaboratorSuggestion`                                                                        |
| `POST /ai/post-assist`                   | `post-assist.*`                         | `Paper` (FROM_PAPER only)                                                                                                                            | `AiRun`                                                                                               |
| `POST /ai/post-tags`                     | `post-tag-suggestion.*`                 | `Topic`                                                                                                                                              | `AiRun`                                                                                               |
| `GET /workspaces/:id/sessions/:sid/prep` | `session-prep.response`                 | `SessionPrep`, `ClubSession`, `PaperChunk`                                                                                                           | `SessionPrep`, `AiRun`                                                                                |
| `POST /workspaces/:id/ask`               | `library-ask.*`                         | `PaperChunk` (filtered by `workspaceId`)                                                                                                             | `PaperChat`, `ChatMessage`, `ChatCitation`, `AiRun`                                                   |
| `GET /workspaces/:id/ai/usage`           | `ai-usage.response`                     | `AiRun`, `Workspace.aiMonthlyLimit`                                                                                                                  | —                                                                                                     |
| `GET /achievements/verification-queue`   | `verification-queue.*`                  | `Achievement` in the units the caller administers, or the whole organization for an organization-wide admin (403 if none; §8), `User`, `Affiliation` | —                                                                                                     |
| `PATCH /achievements/:id/review`         | `achievement-review.request`            | `OrganizationAdmin`, `Achievement`                                                                                                                   | `Achievement` (status, `reviewedById`, `reviewedAt`, reason), `AuditLog`, `Notification` to the owner |
| `POST /me/achievements/extract`          | `achievement-extract.*`                 | —                                                                                                                                                    | `AiRun` only                                                                                          |

## 5. Privacy rules that are specific to AI

- **Retrieval stays inside the tenant.** Every vector query on `PaperChunk` filters by `workspaceId`; "Ask the library" never searches another club's papers. This is the same rule as the spec's rule 5.1, applied to retrieval.
- **Public AI uses public data only.** `PublicPaperSummary`, `Paper.embedding`, recommendations and collaborator suggestions are built only from the public catalog and public profiles.
- **Club posts stay in the club.** A digest includes club posts only for that club's members, and a post's topics inherit its visibility.
- **Nothing private is used for training or kept longer than needed.** Prompts and responses are not logged. CV text is not stored. (The privacy-page wording that promises this still needs team sign-off.)

## 6. Prisma draft for the new AI tables

Written to the conventions in §10: snake_case names through `@map` and `@@map`, `timestamptz` columns, UUIDv7 keys, and `text` plus a `CHECK` for lists that will grow. Each `CHECK` named in a comment is added in the migration, because Prisma cannot express it.

```prisma
enum AiRunStatus {
  OK
  ERROR
  RATE_LIMITED
  REFUSED

  @@map("ai_run_status")
  @@schema("public")
}

model AiRun {
  id            String      @id @default(uuid(7)) @db.Uuid
  feature       String // CHECK ai_run_feature_check: PAPER_SUMMARY, PAPER_QUESTION, LIBRARY_QUESTION, SEMANTIC_SEARCH, DIGEST, POST_ASSIST, SESSION_PREP, ACHIEVEMENT_EXTRACT
  userId        String?     @map("user_id") @db.Uuid
  workspaceId   String?     @map("workspace_id") @db.Uuid
  model         String
  promptVersion String      @map("prompt_version")
  inputTokens   Int         @map("input_tokens")
  outputTokens  Int         @map("output_tokens")
  costMicros    BigInt      @map("cost_micros")
  latencyMs     Int         @map("latency_ms")
  status        AiRunStatus
  createdAt     DateTime    @default(now()) @map("created_at") @db.Timestamptz(3)

  // SetNull on both: deleting a user or a workspace keeps the cost history
  user      User?      @relation(fields: [userId], references: [id], onDelete: SetNull)
  workspace Workspace? @relation(fields: [workspaceId], references: [id], onDelete: SetNull)

  @@index([workspaceId, createdAt], map: "ai_run_workspace_id_created_at_idx")
  @@index([userId, createdAt], map: "ai_run_user_id_created_at_idx")
  @@index([feature, createdAt], map: "ai_run_feature_created_at_idx")
  @@map("ai_run")
  @@schema("public")
}

model PublicPaperSummary {
  id            String   @id @default(uuid(7)) @db.Uuid
  paperId       String   @map("paper_id") @db.Uuid
  kind          String // CHECK public_paper_summary_kind_check: SUMMARY, PLAIN_ENGLISH, TECHNICAL, GAPS, KEY_TERMS
  promptVersion String   @map("prompt_version")
  content       Json
  model         String
  generatedAt   DateTime @default(now()) @map("generated_at") @db.Timestamptz(3)

  paper Paper @relation(fields: [paperId], references: [id], onDelete: Cascade)

  @@unique([paperId, kind, promptVersion], map: "public_paper_summary_paper_id_kind_prompt_version_key")
  @@map("public_paper_summary")
  @@schema("public")
}

model SessionPrep {
  id            String   @id @default(uuid(7)) @db.Uuid
  workspaceId   String   @map("workspace_id") @db.Uuid
  sessionId     String   @map("session_id") @db.Uuid
  promptVersion String   @map("prompt_version")
  overview      String
  questions     Json
  readingGuide  Json     @map("reading_guide")
  model         String
  generatedAt   DateTime @default(now()) @map("generated_at") @db.Timestamptz(3)

  workspace Workspace   @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  session   ClubSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, promptVersion], map: "session_prep_session_id_prompt_version_key")
  @@index([workspaceId, sessionId], map: "session_prep_workspace_id_session_id_idx")
  @@map("session_prep")
  @@schema("public")
}

model FeedDigest {
  id               String   @id @default(uuid(7)) @db.Uuid
  userId           String   @map("user_id") @db.Uuid
  periodStart      DateTime @map("period_start") @db.Date
  basedOnPostCount Int      @map("based_on_post_count")
  points           Json
  model            String
  generatedAt      DateTime @default(now()) @map("generated_at") @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, periodStart], map: "feed_digest_user_id_period_start_key")
  @@map("feed_digest")
  @@schema("public")
}

model Recommendation {
  userId      String   @map("user_id") @db.Uuid
  paperId     String   @map("paper_id") @db.Uuid
  reason      String
  score       Float // double precision
  source      String // CHECK recommendation_source_check: SIMILAR_TO_LIST, CLUB_ACTIVITY, CONNECTION_AUTHOR, TOPIC
  generatedAt DateTime @default(now()) @map("generated_at") @db.Timestamptz(3)

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  paper Paper @relation(fields: [paperId], references: [id], onDelete: Cascade)

  @@id([userId, paperId], map: "recommendation_pkey")
  @@index([paperId], map: "recommendation_paper_id_idx")
  @@map("recommendation")
  @@schema("public")
}

model CollaboratorSuggestion {
  userId          String    @map("user_id") @db.Uuid
  suggestedUserId String    @map("suggested_user_id") @db.Uuid
  reason          String
  sharedTopicIds  String[]  @map("shared_topic_ids") @db.Uuid // cache rebuilt by a job; no FK on purpose
  score           Float // double precision
  generatedAt     DateTime  @default(now()) @map("generated_at") @db.Timestamptz(3)
  dismissedAt     DateTime? @map("dismissed_at") @db.Timestamptz(3)

  user      User @relation("SuggestionsFor", fields: [userId], references: [id], onDelete: Cascade)
  suggested User @relation("SuggestedAs", fields: [suggestedUserId], references: [id], onDelete: Cascade)

  // CHECK collaborator_suggestion_not_self_check: user_id <> suggested_user_id
  @@id([userId, suggestedUserId], map: "collaborator_suggestion_pkey")
  @@index([suggestedUserId], map: "collaborator_suggestion_suggested_user_id_idx")
  @@map("collaborator_suggestion")
  @@schema("public")
}

model PostTopic {
  postId    String   @map("post_id") @db.Uuid
  topicId   String   @map("topic_id") @db.Uuid
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  post  Post  @relation(fields: [postId], references: [id], onDelete: Cascade)
  topic Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@id([postId, topicId], map: "post_topic_pkey")
  @@index([topicId], map: "post_topic_topic_id_idx")
  @@map("post_topic")
  @@schema("public")
}
```

## 7. ER diagrams

All 53 tables, split into four views so each one stays readable, after a Core-only view (§7.0). A table that appears in two views (for example `User` or `Paper`) is the same table; only its key columns are repeated. Columns marked `FK` that point at a table drawn in another view are labelled with that table's name.

Column names in the diagrams are the Prisma field names; the database uses snake_case (§10).

Notation: `||--o{` is one-to-many, `||--o|` is one-to-zero-or-one, `}o--o{` is many-to-many through a join table. Tables new in this document are tagged `NEW` in their first column comment.

**One deviation from spec §6:** `Collection` is drawn as a user's reading list of public papers (`CollectionPaper → Paper`), which is how the frontend uses it. The spec placed collections inside a workspace. If the team also wants folders inside a club's library, that is a separate `WorkspaceFolder` table, not a change to `Collection`.

### Phases

Every table is in the phase of the task that builds it (`backlog/`): **Core** is Sprints 1 to 5 and the minimum bar, **W4** is the paper chat (PROJECT_CONTEXT.md §9), and **Stretch** is built only when no Core task is ready. A Stretch table stays in the diagrams below so the design is complete, but nothing Core depends on it. §7.0 draws only the Core tables.

| Table                    | Phase   | Task            |
| :----------------------- | :------ | :-------------- |
| `User`                   | Core    | built           |
| `ResearcherProfile`      | Core    | task-10         |
| `Affiliation`            | Core    | built           |
| `Organization`           | Core    | built           |
| `OrganizationUnit`       | Core    | built           |
| `OrganizationAdmin`      | Core    | built           |
| `Achievement`            | Core    | task-12         |
| `Connection`             | Core    | task-11         |
| `ResearcherInterest`     | Core    | built           |
| `Subtopic`               | Core    | built           |
| `Topic`                  | Core    | built           |
| `StoredFile`             | Core    | built           |
| `WorkspacePaper`         | Core    | task-17         |
| `Workspace`              | Core    | task-3          |
| `Membership`             | Core    | task-3          |
| `JoinRequest`            | Core    | task-13         |
| `Invitation`             | Core    | task-14         |
| `ClubRating`             | Core    | task-16         |
| `EmailPreference`        | Core    | task-77         |
| `EmailConsentEvent`      | Core    | task-77         |
| `WorkspaceSubtopic`      | Core    | built           |
| `ClubSession`            | Core    | task-32         |
| `Paper`                  | Core    | task-17         |
| `PaperAuthor`            | Core    | task-17         |
| `PaperSubtopic`          | Core    | built           |
| `PaperChunk`             | Core    | task-20         |
| `PaperRating`            | Core    | task-34         |
| `PaperNote`              | Core    | built (task-31) |
| `Collection`             | Core    | task-33         |
| `CollectionPaper`        | Core    | task-33         |
| `Notification`           | Core    | task-52         |
| `AuditLog`               | Core    | task-12         |
| `PaperSummary`           | Core    | task-22         |
| `AiRun`                  | Core    | built           |
| `PaperChat`              | W4      | built (task-27) |
| `ChatMessage`            | W4      | built (task-27) |
| `ChatCitation`           | W4      | built (task-27) |
| `PaperRead`              | Core    | built (task-18) |
| `CollaboratorSuggestion` | Stretch | task-46         |
| `SessionAttendee`        | Stretch | task-44         |
| `SessionPrep`            | Stretch | task-46         |
| `Post`                   | Stretch | built (task-41) |
| `PostAttachment`         | Stretch | task-109        |
| `PostComment`            | Stretch | task-59         |
| `PostReaction`           | Stretch | task-59         |
| `SavedPost`              | Stretch | task-108        |
| `PostTopic`              | Stretch | task-46         |
| `PublicPaperSummary`     | Stretch | task-107        |
| `FeedDigest`             | Stretch | task-46         |
| `Recommendation`         | Stretch | task-42         |
| `RecommendationFeedback` | Stretch | task-42         |
| `McpClient`              | Stretch | cut, task-63    |
| `McpToolSetting`         | Stretch | cut, task-63    |
| `McpToken`               | Stretch | cut, task-63    |
| `McpWorkspaceGrant`      | Stretch | cut, task-63    |

`OrganizationUnit` and `OrganizationAdmin` are Core as flat units with organization-wide or per-unit admins; nesting units under units (`parentId`, `depth`) and an admin covering the units below theirs are Stretch (task-45).

### 7.0 Core tables

The 34 Core tables and how they connect. Columns are in the views below.

```mermaid
erDiagram
  User ||--o| ResearcherProfile : "has"
  User ||--o| EmailPreference : "chooses emails"
  User ||--o{ EmailConsentEvent : "consents"
  User ||--o{ Affiliation : "holds"
  Organization ||--o{ Affiliation : "employs"
  Organization |o--o{ Organization : "parent of"
  Organization ||--o{ OrganizationUnit : "contains"
  OrganizationUnit |o--o{ OrganizationUnit : "parent of"
  OrganizationUnit |o--o{ Affiliation : "in unit"
  User ||--o{ OrganizationAdmin : "administers via"
  Organization ||--o{ OrganizationAdmin : "has admins"
  OrganizationUnit |o--o{ OrganizationAdmin : "scoped to"
  OrganizationUnit |o--o{ Achievement : "asked to verify"
  User ||--o{ Connection : "is one of the pair"
  User ||--o{ Connection : "requested"
  User ||--o{ ResearcherInterest : "lists"
  Subtopic ||--o{ ResearcherInterest : "chosen in"
  Topic ||--o{ Subtopic : "groups"
  User ||--o{ Achievement : "logs"
  Organization |o--o{ Achievement : "verifies"
  User |o--o{ Achievement : "reviewed by"
  User ||--o{ StoredFile : "uploads"
  StoredFile |o--o| User : "avatar of"
  StoredFile |o--o{ WorkspacePaper : "PDF of"
  Organization |o--o{ Workspace : "owns (labs)"
  OrganizationUnit |o--o{ Workspace : "houses (labs)"
  Workspace ||--o{ Membership : "has"
  User ||--o{ Membership : "joins"
  Workspace ||--o{ JoinRequest : "receives"
  User ||--o{ JoinRequest : "sends"
  Workspace ||--o{ Invitation : "sends"
  Workspace ||--o{ ClubRating : "is rated"
  User ||--o{ ClubRating : "rates"
  Workspace ||--o{ WorkspaceSubtopic : "tagged"
  Workspace ||--o{ ClubSession : "schedules"
  User |o--o{ ClubSession : "hosts"
  WorkspacePaper |o--o{ ClubSession : "focus paper"
  Workspace ||--o{ WorkspacePaper : "holds"
  Paper ||--o{ WorkspacePaper : "copied into"
  Paper ||--o{ PaperAuthor : "written by"
  Paper ||--o{ PaperSubtopic : "tagged"
  WorkspacePaper ||--o{ PaperChunk : "split into"
  WorkspacePaper ||--o{ PaperRating : "rated"
  WorkspacePaper ||--o{ PaperNote : "annotated"
  User ||--o{ PaperNote : "writes"
  PaperNote |o--o{ PaperNote : "replies (one level)"
  User ||--o{ Collection : "owns"
  Collection ||--o{ CollectionPaper : "contains"
  Paper ||--o{ CollectionPaper : "listed in"
  User ||--o{ Notification : "receives"
  User |o--o{ AuditLog : "acts"
  WorkspacePaper ||--o{ PaperSummary : "private AI cache"
  User |o--o{ AiRun : "triggers"
  Workspace |o--o{ AiRun : "billed to"
```

### 7.1 People, institutions and achievements

> **Built (2026-12-14, task-12):** `achievement` and `audit_log` exist in `schema.prisma` and the migration `20261214093000_achievements_and_audit_log` (`audit_log` without `mcpClientId`: MCP is cut). Built endpoints, all for a signed-in user:
>
> | Endpoint                                      | Who                                                                                           | What it does                                                                                                                                                                                                                        |
> | :-------------------------------------------- | :-------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
> | `GET /achievements/mine`                      | the owner                                                                                     | Their entries, newest year first                                                                                                                                                                                                    |
> | `GET /achievements/recent`                    | any signed-in user                                                                            | The five newest verified entries of the community, for the home page (task-18); partial index `achievement_recently_verified_idx`                                                                                                   |
> | `POST /achievements`                          | the owner                                                                                     | Logs an entry, always `SELF_REPORTED`, even when it names an institution                                                                                                                                                            |
> | `PATCH /achievements/:id`                     | the owner                                                                                     | Replaces the entry; one already asked (pending, verified or rejected) goes back to `PENDING`, or to `SELF_REPORTED` if the institution was removed                                                                                  |
> | `DELETE /achievements/:id`                    | the owner                                                                                     | Deletes it, in any status (204)                                                                                                                                                                                                     |
> | `POST /achievements/:id/request-verification` | the owner                                                                                     | `SELF_REPORTED` or `REJECTED` to `PENDING`; needs a listed institution                                                                                                                                                              |
> | `POST /achievements/:id/withdraw`             | the owner                                                                                     | `PENDING` to `SELF_REPORTED`                                                                                                                                                                                                        |
> | `GET /achievements/verification-queue`        | institution admins (403 otherwise)                                                            | Pending entries oldest first; decided ones newest first, with who decided and when; counts per status; at most 100 entries, no paging yet                                                                                           |
> | `PATCH /achievements/:id/review`              | an admin of the named institution, or of the unit asked (403 otherwise; never your own entry) | Verifies, or rejects with a reason, only the version the admin saw (the body names its `submittedAt`; 409 if the owner edited it since); writes one `AuditLog` row (`ACHIEVEMENT_VERIFIED` or `ACHIEVEMENT_REJECTED`, no workspace) |
>
> Someone else's entry answers 404 to its owner routes, so nothing leaks. A unit admin sees and decides only entries asked of their own unit; an organization-wide admin, every entry of the organization. The owner is notified in the same transaction (task-52). The moves are in `apps/api/src/achievements/achievement-status.ts`.

> **Built (2026-12-24, task-35):** `institution_ranking` (`organization_id` primary key, cascade with the organization; `verified_count`; `rank`, shared by ties; `computed_at`) holds the institution leaderboard: achievements verified in the last 12 months per `ACTIVE` organization, rewritten nightly. No personal data and no `workspace_id`, so no row-level security. Read by `GET /institutions/leaderboard`, any signed-in user.

```mermaid
erDiagram
  User ||--o| ResearcherProfile : "has"
  User ||--o| EmailPreference : "chooses emails"
  User ||--o{ EmailConsentEvent : "consents"
  User ||--o{ Affiliation : "holds"
  Organization ||--o{ Affiliation : "employs"
  Organization |o--o{ Organization : "parent of"
  Organization ||--o{ OrganizationUnit : "contains"
  OrganizationUnit |o--o{ OrganizationUnit : "parent of"
  OrganizationUnit |o--o{ Affiliation : "in unit"
  User ||--o{ OrganizationAdmin : "administers via"
  Organization ||--o{ OrganizationAdmin : "has admins"
  OrganizationUnit |o--o{ OrganizationAdmin : "scoped to"
  OrganizationUnit |o--o{ Achievement : "asked to verify"
  User ||--o{ Connection : "is one of the pair"
  User ||--o{ Connection : "requested"
  User ||--o{ ResearcherInterest : "lists"
  Subtopic ||--o{ ResearcherInterest : "chosen in"
  Topic ||--o{ Subtopic : "groups"
  User ||--o{ Achievement : "logs"
  Organization |o--o{ Achievement : "verifies"
  User |o--o{ Achievement : "reviewed by"
  User ||--o{ CollaboratorSuggestion : "gets"
  User ||--o{ CollaboratorSuggestion : "is suggested as"
  User ||--o{ StoredFile : "uploads"
  StoredFile |o--o| User : "avatar of"

  User {
    uuid id PK
    text email UK "unique on lower(email); table user_account"
    text name
    bool isPlatformAdmin "platform moderation"
    uuid avatarFileId FK "nullable, unique: StoredFile"
    timestamptz onboardedAt "null until the first-visit form"
    timestamptz createdAt
  }
  StoredFile {
    uuid id PK
    uuid ownerId FK "User"
    uuid workspaceId FK "added with workspaces: PAPER_PDF, club post files"
    text purpose "AVATAR, POST_ATTACHMENT, PAPER_PDF"
    text status "PENDING, READY"
    text objectKey UK "key in the bucket"
    text contentType "checked against the first bytes"
    int sizeBytes
    text originalName
    timestamptz uploadedAt "set when READY"
  }
  EmailPreference {
    uuid userId PK "FK User, task-77"
    bool notifications "default false"
    bool clubUpdates "default false"
    bool news "default false"
    timestamptz agreedAt "first time any category was turned on"
    timestamptz promptedAt "last popover answer or dismissal"
  }
  EmailConsentEvent {
    uuid id PK
    uuid userId FK
    text category "NOTIFICATIONS, CLUB_UPDATES or NEWS"
    bool granted
    text source "POPOVER, SETTINGS or UNSUBSCRIBE"
    timestamptz createdAt
  }
  ResearcherProfile {
    uuid userId PK "FK User"
    text headline
    text bio
    text city
    bool isAbroad
    text orcid
    vector embedding "NEW column: collaborator matching"
  }
  Affiliation {
    uuid id PK
    uuid userId FK
    uuid organizationId FK
    uuid unitId FK "nullable, deepest unit, same organization"
    bool isPrimary "one primary per user"
  }
  Organization {
    uuid id PK
    uuid parentId FK "NEW column: nullable, another organization"
    text name
    text shortName
    text kind "university, company, research centre, NGO, government"
    smallint depth "NEW column: 0 to 2"
  }
  OrganizationUnit {
    uuid id PK
    uuid organizationId FK
    uuid parentId FK "NEW column: null = directly under the organization"
    text kind "NEW column: FACULTY, SCHOOL, DEPARTMENT, DIVISION, CENTRE, OTHER"
    text name
    text shortName "NEW column"
    smallint depth "NEW column: 0 to 3"
  }
  OrganizationAdmin {
    uuid id PK "NEW surrogate key"
    uuid organizationId FK
    uuid userId FK
    uuid unitId FK "NEW column: null = whole organization"
  }
  Connection {
    uuid id PK
    uuid userLowId FK "the two ids sorted: one row per pair"
    uuid userHighId FK
    uuid requesterId FK "one of the pair"
    text status "PENDING, ACCEPTED, DECLINED"
    timestamptz requestedAt
    timestamptz respondedAt "null only while PENDING"
    timestamptz withdrawnAt "sender withdrew a hidden decline"
  }
  Topic {
    uuid id PK
    text slug UK
    text name UK
    int position "display order"
  }
  Subtopic {
    uuid id PK
    uuid topicId FK
    text slug UK
    text name "unique within its topic"
    int position
  }
  ResearcherInterest {
    uuid userId PK "FK User"
    uuid subtopicId PK "FK Subtopic"
  }
  Achievement {
    uuid id PK
    uuid userId FK
    uuid organizationId FK "nullable: self-reported"
    uuid unitId FK "NEW column: nullable, unit asked to verify"
    text type
    text title
    int year
    text proofUrl
    text status "SELF_REPORTED, PENDING, VERIFIED, REJECTED"
    text rejectionReason
    text source "NEW column: MANUAL, AI_EXTRACTED"
    timestamptz submittedAt "NEW column"
    uuid reviewedById FK "NEW column"
    timestamptz reviewedAt "NEW column"
  }
  CollaboratorSuggestion {
    uuid userId PK "NEW, FK User"
    uuid suggestedUserId PK "FK User"
    text reason
    float score "double precision"
    timestamptz dismissedAt
  }
```

### 7.2 Workspaces, clubs and private papers

> **Built (2026-12-12, task-3):** `workspace` and `membership` exist in `schema.prisma` and the migration `20261212115039_workspace_and_membership`, with every column the later tasks need (directory card, settings, AI quota, the rating counters). `founderId` is the founder of a club or lab and becomes null when that account is deleted. **Descoped 2026-12-13 (task-63, migration `20261213124500_drop_personal_workspace_and_mcp_block`):** no `PERSONAL` kind (a user's own papers are reading lists) and no `externalAiBlocked` (MCP is cut). The database rules are tested against Postgres in `apps/api/test/workspace-schema.e2e-spec.ts`. No endpoints yet (task-6).

Every table here except `Paper`, `PaperAuthor` and `PaperSubtopic` is tenant data: it carries `workspaceId`, and `workspaceId` leads its indexes.

```mermaid
erDiagram
  StoredFile |o--o{ WorkspacePaper : "PDF of"
  Organization |o--o{ Workspace : "owns (labs)"
  OrganizationUnit |o--o{ Workspace : "houses (labs)"
  Workspace ||--o{ Membership : "has"
  User ||--o{ Membership : "joins"
  Workspace ||--o{ JoinRequest : "receives"
  User ||--o{ JoinRequest : "sends"
  Workspace ||--o{ Invitation : "sends"
  Workspace ||--o{ ClubRating : "is rated"
  User ||--o{ ClubRating : "rates"
  Workspace ||--o{ WorkspaceSubtopic : "tagged"
  Workspace ||--o{ ClubSession : "schedules"
  User |o--o{ ClubSession : "hosts"
  ClubSession ||--o{ SessionAttendee : "has"
  User ||--o{ SessionAttendee : "attends"
  ClubSession ||--o| SessionPrep : "prepared by AI"
  WorkspacePaper |o--o{ ClubSession : "focus paper"
  Workspace ||--o{ WorkspacePaper : "holds"
  Paper ||--o{ WorkspacePaper : "copied into"
  Paper ||--o{ PaperAuthor : "written by"
  Paper ||--o{ PaperSubtopic : "tagged"
  WorkspacePaper ||--o{ PaperChunk : "split into"
  WorkspacePaper ||--o{ PaperRating : "rated"
  WorkspacePaper ||--o{ PaperNote : "annotated"

  Workspace {
    uuid id PK
    text slug UK
    text name
    text kind "CLUB, LAB"
    text joinPolicy "OPEN, APPROVAL_REQUIRED, INVITE_ONLY"
    text description
    text cadence
    text city "null = online only"
    uuid founderId FK "null once the founder's account is deleted"
    uuid organizationId FK "required when LAB"
    uuid unitId FK "nullable, same organization"
    int aiMonthlyLimit "default 1000"
    int ratingCount
    int ratingSum
    float rankScore "Bayesian score"
    int claritySum "with clarityCount: the public sub-score averages"
    int clarityCount
    int activitySum
    int activityCount
    int mentorshipSum
    int mentorshipCount
  }
  Membership {
    uuid workspaceId PK "FK Workspace"
    uuid userId PK "FK User"
    enum role "ADMIN, MODERATOR, MEMBER"
    timestamptz joinedAt
  }
  JoinRequest {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK
    text message
    text status "one PENDING per user and workspace"
  }
  Invitation {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK "nullable: the person invited"
    text email "nullable: the address invited; exactly one of the two"
    enum role "what accepting makes them"
    text tokenHash UK "SHA-256, the token is only in the email"
    uuid invitedById FK "nullable"
    timestamptz expiresAt "7 days"
    timestamptz acceptedAt "nullable; one open per person or address and workspace"
    timestamptz createdAt
    timestamptz updatedAt
  }
  ClubRating {
    uuid workspaceId PK "FK Workspace"
    uuid userId PK "FK User"
    int stars "1 to 5"
    int clarity "nullable, 1 to 5"
    int activity "nullable, 1 to 5"
    int mentorship "nullable, 1 to 5"
    text review "nullable, at most 1000 characters"
    timestamptz createdAt
    timestamptz updatedAt
  }
  WorkspaceSubtopic {
    uuid workspaceId PK "FK Workspace"
    uuid subtopicId PK "FK Subtopic"
  }
  ClubSession {
    uuid id PK
    uuid workspaceId FK
    uuid hostId FK "User, nullable"
    uuid focusPaperId FK "WorkspacePaper, nullable"
    text title
    timestamptz startsAt
    text location "nullable"
    text meetingUrl "nullable"
  }
  SessionAttendee {
    uuid sessionId PK "FK ClubSession"
    uuid userId PK "FK User"
  }
  SessionPrep {
    uuid id PK "NEW"
    uuid workspaceId FK
    uuid sessionId FK
    text promptVersion
    jsonb questions
    jsonb readingGuide
  }
  Paper {
    uuid id PK
    text title
    text abstract
    text takeaway "NEW column"
    text doi UK
    text arxivId UK
    int year
    int citationCount "NEW column"
    vector embedding "public search by meaning (task-111)"
  }
  PaperAuthor {
    uuid paperId PK "FK Paper"
    int position PK
    text name
    uuid userId FK "nullable: author on CedarScholar"
  }
  PaperSubtopic {
    uuid paperId PK "FK Paper"
    uuid subtopicId PK "FK Subtopic"
  }
  WorkspacePaper {
    uuid id PK
    uuid workspaceId FK
    uuid paperId FK "nullable: private drafts"
    uuid pdfFileId FK "nullable: StoredFile PAPER_PDF"
    text indexStatus "QUEUED, INDEXING, INDEXED, FAILED"
    bool isDraft
  }
  PaperChunk {
    uuid id PK
    uuid workspaceId FK
    uuid workspacePaperId FK
    int ordinal
    text sectionNumber
    vector embedding "HNSW, queried with workspaceId"
  }
  PaperRating {
    uuid id PK
    uuid workspaceId FK
    uuid workspacePaperId FK "unique with userId"
    uuid userId FK "User"
    int stars "1 to 5"
    timestamptz createdAt
    timestamptz updatedAt
  }
  PaperNote {
    uuid id PK
    uuid workspaceId FK
    uuid workspacePaperId FK
    uuid userId FK "the author"
    uuid parentId FK "null: top level; replies one level deep"
    text visibility "PRIVATE, WORKSPACE"
    text body "empty once deleted"
    text paragraphId "nullable: the passage, s2p3"
    timestamptz pinnedAt "one per workspacePaperId"
    timestamptz editedAt
    timestamptz deletedAt
  }
```

> **Built (2026-12-24, task-34):** `paper_rating`, migration `20261224083301_paper_rating`: unique `(workspace_paper_id, user_id)`, composite foreign key `(workspace_id, workspace_paper_id)` to `workspace_paper`, indexes on `workspace_id` and `user_id`, `paper_rating_stars_check`. RLS: members of the club read its ratings, each writes only their own. The average is computed on read.

### 7.3 Posts, reading lists and notifications

```mermaid
erDiagram
  Post ||--o{ PostAttachment : "has files"
  StoredFile ||--o{ PostAttachment : "attached as"
  User |o--o{ Post : "writes"
  Organization |o--o{ Post : "writes"
  OrganizationUnit |o--o{ Post : "writes as unit"
  Workspace |o--o{ Post : "club-only posts"
  Post ||--o{ PostComment : "has"
  PostComment |o--o{ PostComment : "replies (one level)"
  User ||--o{ PostComment : "writes"
  Post ||--o{ PostReaction : "gets"
  User ||--o{ PostReaction : "reacts"
  Post ||--o{ SavedPost : "saved as"
  User ||--o{ SavedPost : "saves"
  Post ||--o{ PostTopic : "about"
  Topic ||--o{ PostTopic : "labels"
  Paper |o--o{ Post : "attached paper"
  ClubSession |o--o{ Post : "attached session"
  Achievement |o--o{ Post : "attached achievement"
  User ||--o{ Collection : "owns"
  Collection ||--o{ CollectionPaper : "contains"
  Paper ||--o{ CollectionPaper : "listed in"
  User ||--o{ Notification : "receives"
  User |o--o{ AuditLog : "acts"

  Post {
    uuid id PK
    uuid authorUserId FK "one of user or organization"
    uuid authorOrganizationId FK
    uuid authorUnitId FK "NEW column: nullable, same organization"
    text category
    text visibility "PUBLIC, WORKSPACE"
    uuid workspaceId FK "required when WORKSPACE"
    text body
    text attachmentType "PAPER, SESSION, ACHIEVEMENT"
    uuid attachedPaperId FK
    uuid attachedSessionId FK
    uuid attachedAchievementId FK
    bool aiAssisted "NEW column"
    timestamptz createdAt "partial feed indexes, see §10"
  }
  PostAttachment {
    uuid postId PK "FK Post"
    uuid fileId PK "FK StoredFile, unique"
    smallint position "0..3"
  }
  PostComment {
    uuid id PK
    uuid postId FK
    uuid parentId FK "nullable"
    uuid userId FK
    text body
    timestamptz createdAt "NEW column"
  }
  PostReaction {
    uuid postId PK "FK Post"
    uuid userId PK "FK User"
    text type "LIKE, CONGRATULATE"
    timestamptz createdAt "NEW column"
  }
  SavedPost {
    uuid userId PK "FK User, first in the key"
    uuid postId PK "FK Post"
    timestamptz savedAt "NEW column"
  }
  PostTopic {
    uuid postId PK "NEW, FK Post"
    uuid topicId PK "FK Topic"
    timestamptz createdAt
  }
  Collection {
    uuid id PK
    uuid userId FK
    text name "CHECK: 1 to 80 characters"
    text description "nullable; CHECK: at most 300 characters"
    bool isDefault "one default per user"
    timestamptz createdAt
    timestamptz updatedAt
  }
  CollectionPaper {
    uuid collectionId PK "FK (userId, collectionId) to Collection"
    uuid paperId PK "FK Paper"
    uuid userId "the list's owner, for row-level security"
    int position "order in the list; gaps allowed"
    timestamptz addedAt
  }
  Notification {
    uuid id PK
    uuid userId FK "cascade"
    uuid workspaceId FK "nullable: null for connections and achievements; cascade"
    text kind "CHECK: the eight kinds in packages/contracts"
    text text "CHECK: at most 300 characters; public facts only"
    text href "CHECK: starts with /"
    bool read
    text idempotencyKey UK
    text emailStatus "CHECK: NONE, PENDING, SENT, SKIPPED"
    timestamptz createdAt
  }
  AuditLog {
    uuid id PK
    uuid actorId FK
    uuid workspaceId FK "nullable"
    uuid mcpClientId FK "NEW column: nullable"
    text action "e.g. ACHIEVEMENT_VERIFIED, MCP_TOOL_CALL"
    jsonb detail "ids and counts only, never content"
  }
```

### 7.4 AI, recommendations and AI tools

```mermaid
erDiagram
  Paper ||--o{ PublicPaperSummary : "public AI cache"
  WorkspacePaper ||--o{ PaperSummary : "private AI cache"
  Workspace ||--o{ PaperChat : "scopes"
  WorkspacePaper |o--o{ PaperChat : "scope PAPER"
  User ||--o{ PaperChat : "asks"
  User ||--o{ PaperRead : "opened"
  WorkspacePaper ||--o{ PaperRead : "opened by"
  Workspace ||--o{ PaperRead : "scopes"
  PaperChat ||--o{ ChatMessage : "contains"
  ChatMessage ||--o{ ChatCitation : "cites"
  WorkspacePaper ||--o{ ChatCitation : "cited paper"
  User ||--o{ FeedDigest : "gets"
  User ||--o{ Recommendation : "gets"
  Paper ||--o{ Recommendation : "suggested"
  User ||--o{ RecommendationFeedback : "gives"
  Paper ||--o{ RecommendationFeedback : "about"
  User |o--o{ AiRun : "triggers"
  Workspace |o--o{ AiRun : "billed to"
  User ||--o{ McpClient : "connects"
  McpClient ||--o{ McpToolSetting : "configures"
  McpClient ||--o{ McpToken : "holds"
  McpClient ||--o{ McpWorkspaceGrant : "granted"
  Workspace ||--o{ McpWorkspaceGrant : "allows"

  PublicPaperSummary {
    uuid id PK "NEW"
    uuid paperId FK
    text kind "SUMMARY, PLAIN_ENGLISH, TECHNICAL, GAPS, KEY_TERMS"
    text promptVersion "unique with paperId and kind"
    jsonb content
  }
  PaperSummary {
    uuid id PK
    uuid workspaceId FK
    uuid workspacePaperId FK
    text mode
    text promptVersion
    text model
    text status "GENERATING, READY, FAILED"
    jsonb blocks "null until READY"
  }
  PaperRead {
    uuid workspaceId PK,FK "NEW table"
    uuid workspacePaperId PK,FK
    uuid userId PK,FK
    timestamptz createdAt
    timestamptz lastReadAt
  }
  PaperChat {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK
    text scope "NEW column: PAPER, LIBRARY"
    uuid workspacePaperId FK "null when LIBRARY"
    text title
    text memory "rolling summary of older turns"
  }
  ChatMessage {
    uuid id PK
    uuid workspaceId FK
    uuid userId "the chat's author"
    uuid chatId FK
    text role "USER, ASSISTANT"
    text text "question, or the points joined"
    jsonb points "ASSISTANT only"
    bool grounded "NEW column"
    text status "READY, FAILED"
  }
  ChatCitation {
    uuid id PK
    uuid workspaceId FK
    uuid userId "the chat's author"
    uuid messageId FK
    uuid workspacePaperId FK "NEW column"
    uuid chunkId FK "SetNull"
    text sectionNumber
    text paragraphId
    int position
  }
  FeedDigest {
    uuid id PK "NEW"
    uuid userId FK
    date periodStart "unique with userId"
    jsonb points "text plus cited postIds"
  }
  Recommendation {
    uuid userId PK "NEW, FK User"
    uuid paperId PK "FK Paper"
    text reason
    float score "double precision"
    text source
  }
  RecommendationFeedback {
    uuid userId PK "FK User"
    uuid paperId PK "FK Paper"
    text verdict "HELPFUL, NOT_RELEVANT"
  }
  AiRun {
    uuid id PK "NEW"
    text feature
    uuid userId FK
    uuid workspaceId FK
    text model
    int inputTokens
    int outputTokens
    bigint costMicros
    text status
  }
  McpClient {
    uuid id PK
    uuid userId FK
    text name
    text oauthClientId UK "NEW column"
    text redirectUris "NEW column: array"
    timestamptz lastUsedAt "NEW column"
    timestamptz revokedAt
  }
  McpToken {
    uuid id PK "NEW"
    uuid clientId FK
    text kind "ACCESS, REFRESH"
    text tokenHash UK "SHA-256, never the token"
    text scopes "array"
    timestamptz expiresAt
    timestamptz revokedAt
  }
  McpToolSetting {
    uuid clientId PK "FK McpClient"
    text tool PK
    bool enabled
    timestamptz createdAt "NEW column"
  }
  McpWorkspaceGrant {
    uuid clientId PK "FK McpClient"
    uuid workspaceId PK "FK Workspace"
    timestamptz createdAt "NEW column"
  }
```

## 8. Organizations and their units

> **Built (2026-12-06):** `organization`, `organization_unit`, `organization_admin` and `affiliation` exist in `schema.prisma` and the migration `20261206220000_cedarscholar_identity_and_institutions`. The starter's tenant `Organization` became this public institution; `User.organizationId` and the global role are gone, and `User.isPlatformAdmin` covers moderation. Built endpoints: `GET /institutions` (any signed-in user, active only) and the platform admin console `GET /organizations`, `GET /organizations/:id`, `PATCH /organizations/:id/approve|reject`. Unit and admin management endpoints are still to come.

An **Organization** is the institution people recognise: a university, company, research centre, NGO or government body. Its faculties, schools, departments and divisions are **units**: parts of that one organization, never organizations of their own. Units nest, so each organization has its own tree.

```
AUB (Organization, kind UNIVERSITY)
├── Faculty of Arts and Sciences      (unit, FACULTY, depth 0)
│   ├── Dept. of Computer Science     (unit, DEPARTMENT, depth 1)
│   └── Dept. of Physics              (unit, DEPARTMENT, depth 1)
└── Faculty of Medicine               (unit, FACULTY, depth 0)

Cedar Analytics (Organization, kind COMPANY, example)
└── Research and Development          (unit, DIVISION, depth 0)
    └── Quant Research                (unit, DEPARTMENT, depth 1)
```

**Why units and not child organizations:** a faculty has no identity outside its university. It is always shown with it ("Dept. of Computer Science · AUB"), it is found through it, and the university stays the single body that researchers, search and following point to. Units also cannot be created on their own; they are added by the organization's admins.

### What a unit can do

| Need                    | How                                                                                                                                                                             |
| :---------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Post as a faculty       | `Post.authorOrganizationId` = AUB and `Post.authorUnitId` = the faculty. The card reads "Faculty of Arts and Sciences · AUB".                                                   |
| Faculty or dept. admins | An `OrganizationAdmin` row with `unitId` set. A row with `unitId = null` is an organization-wide admin.                                                                         |
| Verify achievements     | A researcher can ask a unit to verify (`Achievement.unitId`). The mark reads "Verified by Dept. of Computer Science, AUB". The organization stays `Achievement.organizationId`. |
| Affiliation             | `Affiliation.unitId` points at the deepest unit that applies. "Everyone at AUB" is still `organizationId = AUB`; "everyone in FAS" is the FAS subtree.                          |
| Labs                    | A `LAB` workspace keeps `organizationId` and may set `unitId` ("AUB AI & Data Science Lab", in Computer Science).                                                               |

### The admin rule

An admin's scope covers their unit **and every unit below it**. An organization-wide admin covers the whole tree. So:

- An AUB-wide admin can post as AUB or as any faculty or department, verify anything sent to AUB, and add or rename units anywhere.
- An FAS admin can post as FAS, Computer Science or Physics, verify entries sent to any of them, and add units under FAS. They cannot post as AUB or act for the Faculty of Medicine.
- The verification queue shows each admin the entries inside their scope. An entry sent to AUB with no unit is seen by organization-wide admins only.

> **For now (task-12, Jihad's call, Dec 14):** a unit admin sees only the entries sent to their own unit, not to the units below it. In the seed, the FAS admin therefore does not see requests sent to Computer Science or Physics; an AUB-wide admin does. The cascade above comes with task-45 (Stretch).

### Integrity rules

- **Same organization.** `OrganizationUnit` has `UNIQUE (id, organizationId)`. Every reference to a unit (`parentId`, `Affiliation.unitId`, `OrganizationAdmin.unitId`, `Post.authorUnitId`, `Achievement.unitId`, `Workspace.unitId`) is a composite foreign key `(unitId, organizationId) → OrganizationUnit (id, organizationId)`. A unit of LAU can never be attached to AUB, even through a bug.
- **Depth.** `CHECK (depth BETWEEN 0 AND 3)`: up to four levels of units under an organization. The service sets `depth = parent.depth + 1`.
- **No moves.** A unit's parent is set when it is created and never changes, so the tree cannot form a loop and every `depth` stays right. Moving a unit was dropped (task-8): two moves at once can make a loop, and a move can push the units below it past the depth limit. To reorganize, create the new unit and move people and labs to it.
- **Unique names among siblings:** `UNIQUE NULLS NOT DISTINCT (organizationId, parentId, name)` (Postgres 15 and later).
- **Deleting.** `onDelete: Restrict` everywhere a unit is referenced. A unit with child units, people, posts or labs is renamed, not deleted.

### Queries

Trees are shallow (four levels at most, tens of units per organization), so plain recursive SQL is enough; no closure table or `ltree`.

```sql
-- The units an admin covers: their unit and everything below it
WITH RECURSIVE scope AS (
  SELECT id FROM organization_unit
  WHERE id = $unitId AND organization_id = $orgId
  UNION ALL
  SELECT u.id FROM organization_unit u
  JOIN scope s ON u.parent_id = s.id
  WHERE u.organization_id = $orgId
)
SELECT id FROM scope;
```

The reverse check ("may this user post as this unit?") walks up from the unit through `parentId` and looks for an `OrganizationAdmin` row on any ancestor, or an organization-wide row. Index: `(organizationId, parentId)` on `OrganizationUnit`, `(userId)` on `OrganizationAdmin`.

### Endpoints and contracts (not built yet)

| Endpoint                                  | Who                       | Does                                                |
| :---------------------------------------- | :------------------------ | :-------------------------------------------------- |
| `GET /organizations/:id/units`            | Anyone                    | The unit tree, as a flat list with `parentId`       |
| `POST /organizations/:id/units`           | Admin covering the parent | Adds a unit                                         |
| `PATCH /organizations/:id/units/:unitId`  | Admin covering the unit   | Renames it                                          |
| `DELETE /organizations/:id/units/:unitId` | Admin covering the unit   | Only when nothing references it                     |
| `PUT /organizations/:id/admins`           | Organization-wide admin   | Grants or removes admins, with an optional `unitId` |

Contract changes, when built: a new `organization-unit.response` (`id`, `parentId`, `kind`, `name`, `shortName`); `unit: { id, name, shortName } | null` on the organization variant of `PostAuthor`, on achievement institutions and on affiliations; an optional `unitId` on `post-create.request` and `achievement-create.request`. The frontend does not show units yet.

### Links between organizations

Separately, one organization can sit under another through `Organization.parentId`. This is for bodies that are organizations in their own right but belong together. Faculties and departments are never linked this way; they are units.

```
Cedar Holding (example)            COMPANY       top
└── Cedar Analytics                COMPANY       organization, parentId → Cedar Holding
    └── Research and Development   unit          DIVISION, inside Cedar Analytics

Lebanese University                UNIVERSITY    top
└── Doctoral School of Science     RESEARCH_CENTRE  organization, parentId → LU (if it verifies and posts as itself)
```

**Unit or child organization?** Use a unit when the body is always named with its parent and the parent's admins run it (a faculty, a department, a division). Use a child organization when it has its own public identity: its own directory entry, its own admins, and its own name on verifications (a subsidiary, a separately accredited campus or institute).

| Behaviour         | Child organization                                                                                           |
| :---------------- | :----------------------------------------------------------------------------------------------------------- |
| Name shown        | Its own name, with "Part of Cedar Holding" underneath                                                        |
| Directory         | Listed as an organization; the parent's page also lists its child organizations                              |
| Admins            | Its own. **The parent's admins do not manage it** and cannot post or verify for it                           |
| Units             | Its own unit tree, independent of the parent's                                                               |
| Verification      | In its own name ("Verified by Cedar Analytics")                                                              |
| Creating the link | A platform admin sets `parentId` after both organizations' admins agree; the change writes an `AuditLog` row |

**Rules:**

- `CHECK (depth BETWEEN 0 AND 2)`: at most three levels of organizations. The service sets `depth = parent.depth + 1`.
- **No cycles:** setting `parentId` runs in one transaction that locks the organization and checks that the new parent is not one of its descendants.
- `onDelete: Restrict`: an organization with child organizations cannot be deleted.
- Index `(parentId)`. "Everything in Cedar Holding" is a recursive query over `parentId`, with the same shape as the unit query above.

Contract changes, when built: `parent: { id, name, shortName } | null` on the organization response, and `GET /organizations/:id` lists its child organizations next to its units.

### Prisma draft

```prisma
model OrganizationUnit {
  id             String   @id @default(uuid(7)) @db.Uuid
  organizationId String   @map("organization_id") @db.Uuid
  parentId       String?  @map("parent_id") @db.Uuid
  kind           String // CHECK organization_unit_kind_check: FACULTY, SCHOOL, DEPARTMENT, DIVISION, CENTRE, OTHER
  name           String
  shortName      String?  @map("short_name")
  depth          Int      @db.SmallInt // CHECK organization_unit_depth_check: 0..3
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt      DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  organization Organization       @relation(fields: [organizationId], references: [id], onDelete: Restrict)
  parent       OrganizationUnit?  @relation("UnitTree", fields: [parentId, organizationId], references: [id, organizationId], onDelete: Restrict)
  children     OrganizationUnit[] @relation("UnitTree")

  @@unique([id, organizationId], map: "organization_unit_id_organization_id_key") // target of every composite FK
  @@index([organizationId, parentId], map: "organization_unit_organization_id_parent_id_idx")
  @@map("organization_unit")
  @@schema("public")
}

model OrganizationAdmin {
  id             String   @id @default(uuid(7)) @db.Uuid
  organizationId String   @map("organization_id") @db.Uuid
  userId         String   @map("user_id") @db.Uuid
  unitId         String?  @map("unit_id") @db.Uuid // null = the whole organization
  createdAt      DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  organization Organization      @relation(fields: [organizationId], references: [id], onDelete: Cascade)
  user         User              @relation(fields: [userId], references: [id], onDelete: Cascade)
  unit         OrganizationUnit? @relation(fields: [unitId, organizationId], references: [id, organizationId], onDelete: Restrict)

  // UNIQUE NULLS NOT DISTINCT (organization_id, user_id, unit_id) is added in the migration
  @@index([userId], map: "organization_admin_user_id_idx")
  @@index([organizationId, unitId], map: "organization_admin_organization_id_unit_id_idx")
  @@map("organization_admin")
  @@schema("public")
}
```

```prisma
// Added to the Organization model
model Organization {
  // ...existing columns
  parentId String? @map("parent_id") @db.Uuid
  depth    Int     @default(0) @db.SmallInt // CHECK organization_depth_check: 0..2

  parent   Organization?  @relation("OrganizationLinks", fields: [parentId], references: [id], onDelete: Restrict)
  children Organization[] @relation("OrganizationLinks")

  @@index([parentId], map: "organization_parent_id_idx")
  @@map("organization")
}
```

The `CHECK`s, the sibling-name unique index and the `NULLS NOT DISTINCT` index are not expressible in Prisma; they go in the migration the same way as the pgvector and partial indexes in `docs/schema-review.md`.

## 9. MCP server

> **Cut from scope 2026-12-13 (task-63), after Chris's ERD audit.** This section and the MCP tables in the diagrams are kept only as the plan if MCP comes back as a new task with its own migration.

CedarScholar runs an MCP server so a researcher's own assistant (Claude Desktop, VS Code and others) can work with their library, as `PROJECT_CONTEXT.md` §4.9 describes. It is a stretch goal. Nothing is built yet: the only MCP server configured in the repo today is shadcn's, which is a development tool for adding UI components and is unrelated.

### Where it runs

- An `mcp` module inside the NestJS API (`apps/api/src/mcp/`), served at `POST /mcp` over the Streamable HTTP transport, using the official MCP TypeScript SDK (`@modelcontextprotocol/sdk`).
- Tools call the **same services** as the REST API. The `workspaceId` filters, membership checks and privacy rules exist once, so a tool can never see more than the same user sees on the site.
- No separate service: the API is stateless, so the MCP endpoint scales with it.
- SDK versions and the exact authorization flow are checked against the current MCP specification when the module is built.

### Signing in (OAuth)

| Step               | What happens                                                                                                                       | Stored in                                     |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------- |
| Client registers   | The assistant registers itself (dynamic client registration)                                                                       | `McpClient` (`oauthClientId`, `redirectUris`) |
| User approves      | Consent screen on the site: client name, the tools it asks for, and which workspaces to share. The user must already be signed in. | `McpToolSetting`, `McpWorkspaceGrant`         |
| Authorization code | Single use, with PKCE, valid 60 seconds                                                                                            | Redis `mcp:code:{code}`, never Postgres       |
| Tokens             | Access token valid 1 hour; refresh token valid 30 days and rotated on every use                                                    | `McpToken`, **SHA-256 hash only**             |
| Revoke             | From Settings: sets `McpClient.revokedAt` and revokes every token at once                                                          | `McpClient`, `McpToken`                       |

An expired or revoked token returns 401 with a `WWW-Authenticate` header, so the assistant asks the user to sign in again. That is the "expired MCP sign-in" state in the spec.

### Tools (from the spec)

| Tool               | Kind  | Reads                                                              | Extra rule                                                          |
| :----------------- | :---- | :----------------------------------------------------------------- | :------------------------------------------------------------------ |
| `search_papers`    | read  | `Paper` (public), `WorkspacePaper` in granted workspaces           | Keyword or semantic; private results only from granted workspaces   |
| `read_paper`       | read  | `Paper`, `WorkspacePaper`, `PaperChunk`                            | Full text only for a copy in a granted workspace                    |
| `analyze_pdf`      | read  | `PaperChunk`                                                       | Writes `AiRun`; counts toward the AI quota                          |
| `explore_codebase` | read  | The public repository linked to a paper                            | Public data only                                                    |
| `find_authors`     | read  | `User`, `ResearcherProfile`, `Affiliation`, verified `Achievement` | Public profile fields only                                          |
| `read_notes`       | read  | Notes in granted workspaces                                        | Only notes the user can see on the site                             |
| `manage_library`   | write | `WorkspacePaper`, `Collection`                                     | Off by default; can require approval on the site before each change |

### Every tool call, in order

1. The token hash exists in `McpToken`, is not expired and not revoked; its client is not revoked.
2. The tool is switched on in `McpToolSetting`.
3. For workspace data: the workspace is in `McpWorkspaceGrant`, the user is still a member, and `Workspace.externalAiBlocked` is false. A block always wins over a grant.
4. Rate limit: 60 calls per minute per client, in Redis (`mcp:rl:{clientId}`); over the limit returns 429 with `Retry-After`.
5. The service runs with the user's normal permissions.
6. One `AuditLog` row: `action = MCP_TOOL_CALL`, `mcpClientId`, tool name, workspace, result status and duration. **Never the arguments' text or the returned content.** Model calls also write `AiRun`.
7. `McpClient.lastUsedAt` is updated (at most once a minute, to avoid a write per call).

### Endpoints for the AI tools settings page

| Endpoint                                      | Does                                                    |
| :-------------------------------------------- | :------------------------------------------------------ |
| `GET /me/mcp-clients`                         | Connected clients, their tools, workspaces and last use |
| `PATCH /me/mcp-clients/:id/tools`             | Switches tools on or off                                |
| `PUT /me/mcp-clients/:id/workspaces`          | Replaces the list of shared workspaces                  |
| `DELETE /me/mcp-clients/:id`                  | Revokes the client and its tokens                       |
| `PATCH /workspaces/:id` (`externalAiBlocked`) | Workspace admin blocks or allows external tools         |

### Build order

1. `search_papers` and `read_paper` on public data only, with OAuth and the settings page. This proves sign-in, revoke, the rate limit and audit rows.
2. Workspace grants and the admin block; `read_paper` and `read_notes` on private copies. Add the isolation e2e test from the spec: a client granted workspace A cannot reach anything in workspace B.
3. `analyze_pdf`, `find_authors`, `explore_codebase`.
4. `manage_library` with per-change approval.

### Prisma draft for the new table

```prisma
model McpToken {
  id        String    @id @default(uuid(7)) @db.Uuid
  clientId  String    @map("client_id") @db.Uuid
  kind      String // CHECK mcp_token_kind_check: ACCESS, REFRESH
  tokenHash String    @unique(map: "mcp_token_token_hash_key") @map("token_hash") // SHA-256 of the token; the token itself is never stored
  scopes    String[]
  expiresAt DateTime  @map("expires_at") @db.Timestamptz(3)
  revokedAt DateTime? @map("revoked_at") @db.Timestamptz(3)
  createdAt DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  client McpClient @relation(fields: [clientId], references: [id], onDelete: Cascade)

  @@index([clientId], map: "mcp_token_client_id_idx")
  @@index([expiresAt], map: "mcp_token_expires_at_idx") // the nightly cleanup job
  @@map("mcp_token")
  @@schema("private")
}
```

`McpToken` lives in the `private` schema next to `Session` and `MagicLink`, because it holds credentials. A nightly job deletes tokens that expired or were revoked more than 7 days ago, in batches of 1,000.

## 10. Postgres conventions

These rules apply to every table in this document and in the spec. They come from a review against the PlanetScale Postgres guidance (`.agents/skills/postgres`). The starter's existing tables (`User`, `Session`, `MagicLink` and the rest) are brought in line by the first CedarScholar migration. Nothing is in production yet, so that migration may recreate them; reseed afterwards.

### Names

- **Tables:** singular snake_case through `@@map` (`organization_unit`, `post_comment`). Prisma models keep PascalCase in TypeScript.
- **Columns:** snake_case through `@map` (`created_at`, `workspace_id`). Prisma fields keep camelCase.
- **`User` maps to `user_account`**, because `user` is a reserved word in Postgres.
- **Constraint and index names** are set with `map:`: indexes `{table}_{columns}_idx`, unique constraints `{table}_{columns}_key`, checks `{table}_{rule}_check`.
- The ER diagrams in §7 use the Prisma field names (camelCase); the database names follow this section.

### Keys and types

| Rule                                    | How                                                                                                               | Why                                                                                                      |
| :-------------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| UUIDv7 primary keys                     | `@id @default(uuid(7)) @db.Uuid`; `DEFAULT uuidv7()` in raw SQL (built into Postgres 18)                          | Time-ordered ids keep B-tree inserts at the end of the index; random v4 ids fragment fast-growing tables |
| Join tables use a composite primary key | `@@id([userId, postId])`, most selective lookup column first                                                      | No surrogate id to index                                                                                 |
| Every timestamp has a time zone         | `@db.Timestamptz(3)` on every `DateTime`; `@db.Date` for plain dates                                              | Prisma's default `DateTime` is `timestamp` without a time zone                                           |
| `created_at` on every table             | `created_at timestamptz NOT NULL DEFAULT now()`; `updated_at` on tables that change                               | Ordering, retention and debugging                                                                        |
| `NOT NULL` by default                   | Nullable only where "none" is a real state                                                                        |                                                                                                          |
| Lists that will grow                    | `text` plus a `CHECK`; the Zod enum in `packages/contracts` is the TypeScript type                                | A Postgres enum value can be added but never removed or renamed                                          |
| Short, stable statuses                  | A Postgres enum is fine (`ai_run_status`, membership role)                                                        |                                                                                                          |
| Emails                                  | Lowercased at the API boundary; `CREATE UNIQUE INDEX user_account_email_lower_key ON user_account (lower(email))` | `Layla@aub.edu.lb` and `layla@aub.edu.lb` are one account; no `citext` extension type                    |
| Scores                                  | `double precision` (Prisma `Float`)                                                                               |                                                                                                          |

### CHECK constraints added in the migration

| Table                     | Constraint                                                                                                                                                                                                                                            |
| :------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `post`                    | `post_one_author_check`: `num_nonnulls(author_user_id, author_organization_id) = 1`                                                                                                                                                                   |
| `post`                    | `post_unit_needs_organization_check`: `author_unit_id IS NULL OR author_organization_id IS NOT NULL`                                                                                                                                                  |
| `post`                    | `post_workspace_visibility_check`: `(visibility = 'WORKSPACE') = (workspace_id IS NOT NULL)`                                                                                                                                                          |
| `post`                    | `post_one_attachment_check`: `attachment_type` is null and no `attached_*_id` is set, or it names the one `attached_*_id` that is set                                                                                                                 |
| `post`                    | `post_visibility_check`, `post_category_check`, `post_attachment_type_check`: allowed values                                                                                                                                                          |
| `paper_chat`              | `paper_chat_scope_check`: `scope IN ('PAPER', 'LIBRARY')`; `paper_chat_scope_paper_check`: `(scope = 'PAPER') = (workspace_paper_id IS NOT NULL)`                                                                                                     |
| `chat_message`            | `chat_message_role_check`: `USER`, `ASSISTANT`; `chat_message_status_check`: `READY`, `FAILED`                                                                                                                                                        |
| `paper_note`              | `paper_note_visibility_check`; `paper_note_body_check`: 1 to 5,000 characters, empty once deleted; `paper_note_pinned_check`: only a shared, top-level, not deleted note is pinned                                                                    |
| `collaborator_suggestion` | `collaborator_suggestion_not_self_check`: `user_id <> suggested_user_id`                                                                                                                                                                              |
| `organization_unit`       | `organization_unit_depth_check`: `depth BETWEEN 0 AND 3`; `organization_unit_kind_check`                                                                                                                                                              |
| `institution_ranking`     | `institution_ranking_verified_count_check`: `verified_count > 0`; `institution_ranking_rank_check`: `rank > 0`                                                                                                                                        |
| `organization`            | `organization_depth_check`: `depth BETWEEN 0 AND 2`                                                                                                                                                                                                   |
| `workspace`               | `workspace_lab_needs_organization_check`, `workspace_unit_needs_organization_check`, `workspace_kind_check` (CLUB or LAB; the personal checks were dropped in task-63)                                                                                |
| `workspace`               | `workspace_kind_check`, `workspace_join_policy_check`, `workspace_paper_add_policy_check`, `workspace_slug_format_check`, `workspace_name_check`, `workspace_ai_monthly_limit_check`, `workspace_rating_counters_check`, `workspace_rank_score_check` |
| `paper_summary`           | `paper_summary_mode_check`, `paper_summary_status_check`, `paper_summary_ready_blocks_check` (task-22)                                                                                                                                                |
| `ai_run`                  | `ai_run_feature_check`, plus the `kind` and `source` checks on `public_paper_summary`, `recommendation` and `mcp_token`                                                                                                                               |
| `email_consent_event`     | `email_consent_event_category_check`, `email_consent_event_source_check`: allowed values (task-77)                                                                                                                                                    |
| `club_updates_email`      | `club_updates_email_status_check`: PENDING, SENT, EMPTY (task-78)                                                                                                                                                                                     |

`club_updates_email` (task-78) is the daily club summary's ledger: one row per person and Beirut calendar day (primary key `user_id, day`, cascade with the user), `status` PENDING while the job decides, then SENT or EMPTY. The primary key is what makes a second run for the same day send nothing. It has no `workspace_id` and no RLS: only the system job writes it, and what the email lists comes from `app.club_updates_for(user, since, until, per_club)` (the half-open window `[since, until)` fixed by the plan), a `SECURITY DEFINER` function that reads the person's current clubs only.

### Indexes

Postgres does not index foreign keys by itself. Every foreign key is covered by the primary key, a unique key or one of these indexes, so deleting a user, paper or workspace never scans a whole table. Tenant tables keep `workspace_id` first, as `docs/schema-review.md` requires.

| Table                 | Index                                                                                                                   | Serves                                                  |
| :-------------------- | :---------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| `user_account`        | `UNIQUE (lower(email))`                                                                                                 | Sign-in, one account per email                          |
| `post`                | `(created_at DESC, id DESC) WHERE visibility = 'PUBLIC'`                                                                | The public half of the feed                             |
| `post`                | `(workspace_id, created_at DESC, id DESC) WHERE visibility = 'WORKSPACE'`                                               | The club half of the feed                               |
| `post`                | `(author_user_id, created_at DESC)`, `(author_organization_id, created_at DESC)`                                        | Profile and organization pages; the author foreign keys |
| `post`                | `(attached_paper_id)`, `(attached_session_id)`, `(attached_achievement_id)`, `(author_unit_id, author_organization_id)` | "Posts about this paper"; foreign keys                  |
| `post_comment`        | `(post_id, created_at)`, `(parent_id)`, `(user_id)`                                                                     | A post's thread; foreign keys                           |
| `post_reaction`       | Primary key `(post_id, user_id)`; `(user_id)`                                                                           | Counts per post; the user foreign key                   |
| `saved_post`          | Primary key `(user_id, post_id)`; `(user_id, saved_at DESC)`; `(post_id)`                                               | "My saved posts", newest first                          |
| `notification`        | `(user_id, created_at DESC)`; `(user_id) WHERE NOT read`                                                                | The notification list; the unread badge                 |
| `achievement`         | `(organization_id, status, submitted_at)`; `(user_id)`; `(reviewed_by_id)`; `(unit_id, organization_id)`                | The verification queue; the ledger; foreign keys        |
| `institution_ranking` | Primary key `(organization_id)`; `(rank)`                                                                               | The leaderboard, best first                             |
| `affiliation`         | `(user_id)`; `(unit_id, organization_id)`; partial unique `(user_id) WHERE is_primary`                                  | Profiles; foreign keys; one primary per user            |
| `workspace`           | `(organization_id)`; `(unit_id, organization_id)`; `(founder_id)`; `(kind, rank_score DESC)`                            | Labs of an organization or unit; the club directory     |
| `membership`          | Primary key `(workspace_id, user_id)`; `(user_id)`                                                                      | Members of a workspace; "my workspaces"                 |
| `club_session`        | `(workspace_id, starts_at)`; `(host_id)`                                                                                | A club's upcoming sessions; the host foreign key        |
| `chat_citation`       | `(workspace_id, workspace_paper_id)`                                                                                    | Library-chat citations; the foreign key                 |
| `mcp_client`          | `(user_id)`                                                                                                             | The AI tools settings page                              |
| `mcp_workspace_grant` | Primary key `(client_id, workspace_id)`; `(workspace_id)`                                                               | Grants for a workspace; the foreign key                 |
| `audit_log`           | `(actor_id, created_at)`; `(workspace_id, created_at)`; `(mcp_client_id)`                                               | Audit views; foreign keys                               |

Each index is checked with `EXPLAIN (ANALYZE, BUFFERS)` on seeded data before it ships, and the plan before and after goes in the PR. An index that turns out unused is reported, never dropped without the team agreeing.

### Finding slow queries

Indexes are added for two reasons only: preventive (foreign keys, columns every query filters or sorts on) or evidence. The evidence is `pg_stat_statements`, preloaded in Docker and created by migration `20261207120000_pg_stat_statements`. Rank by **total** time, because a 5 ms query run 10,000 times costs more than one slow report:

```sql
SELECT calls, round(total_exec_time) AS total_ms, round(mean_exec_time, 1) AS mean_ms, query
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;

-- Indexes never used since the statistics were reset
SELECT relname, indexrelname FROM pg_stat_user_indexes WHERE idx_scan = 0;
```

Fix in this order and stop at the first step that is enough: the query itself (only needed columns, no N+1), an index, pagination, more compute, materialized views, read replicas, partitioning, sharding.

### Pagination and migrations

- **Keyset pagination for every list that grows:** the feed, a workspace's papers, comments, notifications, the audit log. Order by `(created_at, id)` and page with `WHERE (created_at, id) < ($cursor_at, $cursor_id)`. `OFFSET` gets slower with every page and skips or repeats rows when new ones arrive, so it is kept for small, admin-only lists such as institutions.
- **Lock timeout:** every migration starts with `SET lock_timeout = '5s'`. An `ALTER TABLE` waiting for a lock blocks every query that arrives after it; with the timeout the deploy fails fast and is rerun.
- **Breaking changes once live:** expand and contract across deploys (add the new column, write both, backfill, read the new one, stop writing the old, drop it). Until the first production deploy, migrations may still recreate tables.

### The feed query

The feed pages with a `(created_at, id)` cursor, never `OFFSET`. Public posts and club posts are read separately, so each half uses its own partial index, then merged. The club half reads each club's newest posts on its own: one scan with `workspace_id = ANY (...)` is not in time order, so it read every post of every club (83 ms against 0.5 ms on 60,000 posts, task-41):

```sql
(SELECT id, created_at FROM post
 WHERE visibility = 'PUBLIC'
   AND (created_at, id) < ($cursor_at, $cursor_id)
 ORDER BY created_at DESC, id DESC
 LIMIT 20)
UNION ALL
(SELECT found.id, found.created_at
 FROM unnest($my_workspace_ids) AS club(id)
 CROSS JOIN LATERAL (
   SELECT id, created_at FROM post
   WHERE visibility = 'WORKSPACE'
     AND workspace_id = club.id
     AND (created_at, id) < ($cursor_at, $cursor_id)
   ORDER BY created_at DESC, id DESC
   LIMIT 20) AS found)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

The page's posts, authors, attachments and counts are then loaded in batches with `WHERE id = ANY ($ids)`, never one query per post.

> **Built (2026-12-27, task-41):** `post` with a person or an organization as author. Columns arrive with the feature that writes them, each with its checks and indexes: `author_unit_id` with unit posting (task-45), `attachment_type` and the `attached_*_id` columns with attachments (task-109), `ai_assisted` with AI writing help. `post_body_check` (1 to 3,000 characters) was added.

### Counts on posts

`post` has **no** like, congratulate or comment counter columns. Every reaction would update the same row of a popular post, which causes lock waits and dead rows for vacuum to clean. Counts are computed for the 20 posts on a page from `post_reaction (post_id, …)` and `post_comment (post_id, …)`. "Top" ranks only the posts inside the `since` window (day, week or month). **Trigger to revisit:** that ranking query showing in slow-query logs; the fix then is a score table refreshed by a job, not counters on `post`.

### Growth and retention

| Table          | Grows with                      | Retention                                 |
| :------------- | :------------------------------ | :---------------------------------------- |
| `ai_run`       | Every model call                | Kept 24 months for cost reports           |
| `audit_log`    | Every admin action and MCP call | Kept 24 months                            |
| `notification` | Every event                     | Read notifications deleted after 90 days  |
| `chat_message` | Every AI question               | Kept while the chat exists                |
| `feed_digest`  | One row per user per week       | Deleted after 90 days                     |
| `mcp_token`    | Every sign-in and refresh       | Deleted 7 days after expiry or revocation |

- Retention jobs delete in batches of 1,000 rows, so no long transaction holds back vacuum.
- No table is partitioned yet. **Trigger:** `ai_run`, `audit_log` or `notification` passing about 10 million rows or 50 GB. They are then partitioned by month on `created_at`, the primary key becomes `(id, created_at)`, and old months are dropped instead of deleted. Nothing references these tables, so no foreign key blocks that change.

## 11. Files and attachments

> **Built (2026-12-07):** `stored_file`, `user_account.avatar_file_id`, the upload endpoints, profile photos and the hourly cleanup. `post_attachment` and `workspace_paper.pdf_file_id` are designs: they arrive with the `post` and `workspace_paper` tables.

Files live in one S3-compatible bucket: RustFS in local Docker, **Cloudflare R2** in production (no egress fees, which matters for PDFs read many times). Postgres keeps one `stored_file` row per object; the rows that use a file point at it.

### Upload flow

The bytes never pass through the API, so API instances stay small, stateless and fast.

```
browser                          API                                bucket
   │ POST /files/uploads ───────▶ check purpose, type, size, rate
   │                              insert stored_file (PENDING)
   │ ◀── fileId + signed PUT URL (10 min, type and length signed)
   │ PUT bytes ──────────────────────────────────────────────────▶ object
   │ POST /files/:id/complete ──▶ HEAD object: size matches?
   │                              GET first 16 bytes: real type matches?
   │                              ok → READY · mismatch → delete object + row
   │ ◀── FileResponse { id, url }
   │ PUT /me/avatar { fileId } ─▶ must be own, READY, purpose AVATAR
```

Reading goes through `GET /files/:id/content`: the API checks who may read the file and answers with a 302 to a signed GET link (15 minutes), served with the stored content type and `Content-Disposition: inline`. Because the URL is stable, it works directly as an `<img src>`.

### Rules per purpose

| Purpose           | Types                | Max   | Who can read                                                                        | Used by                              |
| :---------------- | :------------------- | :---- | :---------------------------------------------------------------------------------- | :----------------------------------- |
| `AVATAR`          | JPEG, PNG, WebP      | 5 MB  | Every signed-in user                                                                | `user_account.avatar_file_id`        |
| `POST_ATTACHMENT` | JPEG, PNG, WebP, PDF | 20 MB | Today the owner; with posts: anyone who can read the post (public, or club members) | `post_attachment` (up to 4 per post) |
| `PAPER_PDF`       | PDF                  | 50 MB | Today the owner; with workspaces: members of `stored_file.workspace_id`             | `workspace_paper.pdf_file_id`        |

The limits live in `packages/contracts` (`fileRules`): the web app checks them before uploading, the API enforces them. Each user may request 30 uploads per hour (Redis, the same `RateLimitService` as sign-in links); a request over the limit gets 429 with a `Retry-After` header. SVG and HTML are never accepted, because a browser runs scripts inside them.

### Tables

```prisma
model StoredFile {
  id           String    @id @default(uuid(7)) @db.Uuid
  ownerId      String    @map("owner_id") @db.Uuid
  purpose      String    // CHECK: AVATAR, POST_ATTACHMENT, PAPER_PDF
  status       String    @default("PENDING") // CHECK: PENDING, READY
  objectKey    String    @unique @map("object_key")
  contentType  String    @map("content_type")
  sizeBytes    Int       @map("size_bytes")
  originalName String    @map("original_name")
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  uploadedAt   DateTime? @map("uploaded_at") @db.Timestamptz(3)
  // with workspaces: workspaceId String? @map("workspace_id") @db.Uuid, indexed
  @@map("stored_file")
}

// Designed, built with posts: the files shown under a post
model PostAttachment {
  postId   String @map("post_id") @db.Uuid
  fileId   String @unique @map("file_id") @db.Uuid // a file belongs to one post
  position Int    @db.SmallInt // CHECK 0..3: at most four files
  post     Post       @relation(fields: [postId], references: [id], onDelete: Cascade)
  file     StoredFile @relation(fields: [fileId], references: [id], onDelete: Restrict)
  @@id([postId, position])
  @@map("post_attachment")
}

// Designed, built with workspaces: a private copy's PDF
// WorkspacePaper.pdfFileId String? @unique @map("pdf_file_id") @db.Uuid
//   → StoredFile, onDelete: SetNull; the file's workspace_id equals the paper's
```

Database rules (appended to the migration, see §10): `stored_file_purpose_check`, `stored_file_status_check`, `stored_file_size_check` (positive), `stored_file_ready_check` (`READY` exactly when `uploaded_at` is set), and a partial index on `created_at WHERE status = 'PENDING'` for the cleanup job. `post_attachment` is separate from `post.attachment_type`: that column links one paper, session or achievement; files are a list next to it.

### Keys, names and deletion

- **Object keys** are `<purpose>/<random uuid>.<ext>` (`avatars/…`, `post-attachments/…`, `paper-pdfs/…`). They never contain a user id or file name, so a leaked key reveals nothing and names cannot collide or escape a folder.
- **The original name** is kept only for display and downloads, with path parts and control characters removed.
- **Deleting** removes the object first, then the row. If the object delete fails the row stays, and the cleanup job retries.
- **Cleanup** (BullMQ `files` queue, one job scheduler shared by every API instance, hourly): deletes `PENDING` rows older than 24 hours, `READY` avatars that no user points at after 24 hours (uploaded but never used, or replaced when the delete failed) and `READY` paper PDFs that no `workspace_paper` points at after 24 hours (uploaded but never added, or left when removing a draft could not delete the object). Batches of 200.
- **Account deletion** cascades the rows; a retention job must delete their objects first (built with account deletion).

### Production setup (R2)

1. Create the bucket and an API token limited to it (Object Read and Write).
2. CORS rule: origin = the web app's URL, methods `GET` and `PUT`, header `content-type`. In development the API sets this rule itself.
3. Set `S3_ENDPOINT=https://<account>.r2.cloudflarestorage.com`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`; leave `S3_PUBLIC_ENDPOINT` unset and `S3_FORCE_PATH_STYLE=false`.
4. Keep the bucket private. Every read goes through the API's access check.

Locally the same variables point at the `storage` container (see `apps/api/.env.example`): path-style URLs and region `us-east-1`, because RustFS refuses R2's `auto` region when creating the bucket. In Docker, `S3_ENDPOINT` is `http://storage:9000` for the API and `S3_PUBLIC_ENDPOINT` is `http://localhost:9000` for links the browser opens.

### Later, each with its trigger

| Addition                                     | Trigger                                                              |
| :------------------------------------------- | :------------------------------------------------------------------- |
| Resized avatar variants (a job with `sharp`) | Feed pages loading full-size photos show up in page-weight checks    |
| Malware scanning of PDFs                     | Files shared beyond their owner (club posts, workspace PDFs)         |
| CDN caching of avatars                       | Avatar redirects showing up as a top API route                       |
| Per-user storage quota                       | Any user above about 1 GB, or storage cost growing faster than users |

### Public search as built (task-111)

| Table                    | Columns                                                                           | Notes                                                                                                                              |
| :----------------------- | :-------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| `search_outbox`          | `id` bigint, `kind` (PAPER, PERSON, CLUB, INSTITUTION), `entity_id`, `created_at` | Written by triggers on the 11 tables behind the indexes, in the transaction of the change. Deleted once Meilisearch has the change |
| `search_query_embedding` | `query_hash` and `model` (key), `embedding`, `created_at`, `last_used_at`         | The cache of search vectors. No text and no user. Deleted 30 days after the last use                                               |

Neither is a tenant table: both hold public ids or hashes only. How they are used: [ARCHITECTURE.md, Public search](../ARCHITECTURE.md#public-search).

### Notification as built (task-52)

Migration `notifications`. A row is written only by `app.notify(...)`, a `SECURITY DEFINER` function the producer calls inside its own transaction (`ON CONFLICT (idempotency_key) DO NOTHING`, so a re-run adds nothing and returns NULL). `cedar_app` has no `INSERT` or `DELETE` policy. `workspace_id` is set for club events and null for connections and achievements, so the table has forced RLS and policies like any tenant table:

- `notification_select`: `user_id = app.user_id()` and (`workspace_id IS NULL`, or `kind = 'JOIN_REFUSED'`, or the person is a member of that club now). A club's notifications disappear for someone who left it; a refusal is meant for a person who never became a member.
- `notification_update`: the owner only, for "mark as read".
- Indexes: `(user_id, created_at DESC)`, `(workspace_id)`, partial `(user_id) WHERE NOT read` (the badge) and partial `(created_at) WHERE email_status = 'PENDING'` (the sweeper).
- `email_status`: `NONE` (no email asked), `PENDING` (to send), `SENT`, `SKIPPED` (no consent at send time, or no longer a member). Three more definer functions serve the email job: `app.notification_email(id)`, `app.set_notification_email(id, status)` and `app.pending_notification_emails(before, max)`.
- Read notifications are not deleted yet; the 90-day cleanup of §3 is a follow-up.

## 12. Publishing papers

Anyone with a complete profile can share research; readers always see what has been reviewed (task-113, PROJECT_CONTEXT.md §4.11). Designed here, built by task-114 to task-128. We check that a paper is genuine research, not that its results are correct.

### What real papers look like

Measured on 2026-12-31 on 355 Crossref records found by the names of four Lebanese universities (2,296 author entries with a Lebanese affiliation), and on 100 of the 2,844 DataCite records with a Beirut affiliation. The rules below follow from it.

| Found                                                                                                                                                                    | So                                                                                             |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| 76 of the 355 papers with a DOI (21%) are preprints (`posted-content`)                                                                                                   | A DOI does not mean Published: the label comes from the record's type                          |
| 12% of the author entries carry an ORCID iD                                                                                                                              | A confirmed ORCID (task-116) helps, but the name match does most of the work                   |
| Of 245 people with an ORCID iD, 4 have their name spelled in more than one way ("Mohamad" and "Mohammad Mroueh"), and 6% of the entries have an initial for a first name | Only the same full name is accepted at once. Anything close goes to a person, never to a guess |
| 1 of the 355 papers has two authors with the same full name                                                                                                              | One account per author position, and a repeated name goes to a person                          |
| 37 of the 100 DataCite records are datasets, software or collections                                                                                                     | A DOI of something that is not a paper is refused, with a message that says so                 |

### The rules

| Rule                        | Value                                                                                                                                                                                                                                    |
| :-------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can add                 | A user with a complete profile (`onboarded_at` is set)                                                                                                                                                                                   |
| Who decides doubtful papers | Platform admins, within 3 days                                                                                                                                                                                                           |
| Limit                       | 2 community papers a person in any 30 days, counted when first sent. Sending a refused one again does not count                                                                                                                          |
| Labels                      | `PUBLISHED`: "Published". `NOT_REVIEWED`: "Preprint, not peer reviewed" (or "Report, …", "Thesis, …", from the type). `COMMUNITY`: "Community, not reviewed". Never "Verified", which means that an institution confirmed an achievement |
| Reading without an account  | Title, authors, abstract and label: yes (task-124). The PDF: as its author chooses (task-121)                                                                                                                                            |
| Clubs                       | Publishing under a club's name: admins and moderators. Approval of a member's paper: always. Both can be changed by the club's admins (task-122)                                                                                         |

**The author check** (task-115). Names are compared after removing accents, case, hyphens and punctuation, whatever the order of the words.

| The caller                                                                                                       | Result           |
| :--------------------------------------------------------------------------------------------------------------- | :--------------- |
| Their confirmed ORCID iD is on one of the authors (task-116)                                                     | Accepted         |
| Their full name, of two whole words or more, is the name of exactly one author, whom nobody has claimed          | Accepted         |
| Their name is close (an initial, a missing or different word), is there twice, or that author is already claimed | A person decides |
| Nothing in the author list is close                                                                              | A person decides |

A name is not proof: anyone can type any name on a profile. That is why an author position holds one account, why a paper can be reported (task-118), and why the profile never says "verified" next to a paper.

**Preprints from other sites are accepted on purpose.** Anyone can post a preprint elsewhere under any author names, and adding its DOI or arXiv ID here makes its details public at once, with none of the checks or the limit of a community paper. We list what is already public elsewhere, we do not publish it: the page says "Preprint, not peer reviewed" and links to the source. Reporting (task-118) is the safeguard.

### A paper being checked is not in `paper`

Every row in `paper` is public: the catalog, public search, "similar papers" and the embedding job all read it. So a community paper lives in `paper_submission` until it is accepted. Accepting it writes `paper`, `paper_author` and `paper_authorship` in one transaction, with `lookup_status` `FOUND` (there is nothing to look up): that is what public search and the embedding job select, and the triggers of §11 tell them. Nothing has to remember to filter it out. A paper with a DOI or arXiv id is public knowledge already, so its `paper` row is made at once, as for a club's library; only the claim to be its author waits.

```mermaid
stateDiagram-v2
  [*] --> CLUB_REVIEW: under a club's name, approval needed
  [*] --> CHECKING
  CLUB_REVIEW --> CHECKING: the club approves, or the author drops the club
  CLUB_REVIEW --> REFUSED: the club refuses
  CHECKING --> ACCEPTED: clear
  CHECKING --> IN_REVIEW: doubtful, the check failed, or a first community paper
  CHECKING --> REFUSED: not a readable PDF, already here, unknown id
  IN_REVIEW --> ACCEPTED: a platform admin
  IN_REVIEW --> REFUSED: a platform admin, with a reason
  REFUSED --> CLUB_REVIEW: sent again, still under a club's name that needs approval
  REFUSED --> CHECKING: sent again, with no club or none that must approve
  CLUB_REVIEW --> CANCELLED: the author
  CHECKING --> CANCELLED: the author
  IN_REVIEW --> CANCELLED: the author
  REFUSED --> CANCELLED: the author
```

- Every step is one `UPDATE … WHERE id = … AND status = <the state it leaves>`. When it changes no row, someone else was first: a job stops, an admin gets 409.
- A platform admin says which author the person is. When another account has that author, the admin can move it: the other person's submission becomes `REFUSED`, and they are told (task-114).
- The AI check never leads to `REFUSED` (task-120). Only fixed rules and people refuse.
- A refused submission keeps its text and reason so it can be fixed; its PDF is deleted after 30 days, and sending it again then needs the file again.
- Sending again goes through the same first step as a new submission, so a club that refused a paper is asked again before its name can appear on it.
- A paper with an id counts toward no limit, so taking it back deletes the row (task-115). For a community paper: the author can cancel a submission that is not accepted. Its text, file and co-authors are deleted at once; the empty row stays until 30 days after it was first sent, so cancelling does not give back a place in the monthly limit. An accepted paper is withdrawn, not deleted.

**An accepted paper has a state too** (task-118): `ACTIVE`, `HIDDEN` (reported or objected to, until a person decides) or `WITHDRAWN` (its page stays, with a public note and no PDF). Every public read asks for `ACTIVE`, except the paper's own page, which shows a withdrawn one. In public search, `state` joins the columns `paper_search_outbox_update` watches and the condition of `search-documents.service.ts` and `paper-embedding.service.ts`: otherwise a paper hidden by its state alone would stay in the index. A club's private copy stays either way: its members' notes are theirs.

### Tables

Each task adds only the columns something writes when it ships.

```prisma
// One person's request: "this is my paper" (IDENTIFIER) or a community paper.
// Private: its submitter, platform admins, and the moderators of the club it
// names while the club decides.
model PaperSubmission {
  id              String    @id @default(uuid(7)) @db.Uuid
  submitterId     String    @map("submitter_id") @db.Uuid
  kind            String // CHECK: IDENTIFIER, COMMUNITY
  status          String    @default("CHECKING") // CHECK: CLUB_REVIEW, CHECKING, IN_REVIEW, ACCEPTED, REFUSED, CANCELLED
  paperId         String?   @map("paper_id") @db.Uuid // from the start for IDENTIFIER; set on acceptance for COMMUNITY
  authorPosition  Int?      @map("author_position") // IDENTIFIER: which author they say they are; null = not in the list
  // COMMUNITY only, moved to `paper` on acceptance
  title           String?
  abstract        String?
  englishSummary  String?   @map("english_summary")
  type            String? // CHECK: PUBLISHED_PAPER, PREPRINT, REPORT, THESIS
  language        String? // CHECK: ar, fr, en
  pdfFileId       String?   @unique(map: "paper_submission_pdf_file_id_key") @map("pdf_file_id") @db.Uuid
  contentHash     Bytes?    @map("content_hash") // SHA-256 of the file, for "already here"
  rightsAgreedAt  DateTime? @map("rights_agreed_at") @db.Timestamptz(3)
  emailResult     Boolean   @default(false) @map("email_result") // "Email me the result?", their consent for this one email
  aiVerdict       Json?     @map("ai_verdict") // the three answers with reasons, kept beside the person's decision (task-120)
  refusalReason   String?   @map("refusal_reason") // set exactly when REFUSED
  workspaceId     String?   @map("workspace_id") @db.Uuid // the club whose name it asks for (task-122)
  createdAt       DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt       DateTime  @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@index([submitterId, createdAt], map: "paper_submission_submitter_id_created_at_idx") // "my submissions", the limit
  @@index([paperId], map: "paper_submission_paper_id_idx")
  @@index([workspaceId, status], map: "paper_submission_workspace_id_status_idx") // the club's queue
  @@map("paper_submission")
  @@schema("public")
}

// "This user is this author of this paper": what a profile lists. Public.
model PaperAuthorship {
  paperId   String   @map("paper_id") @db.Uuid
  userId    String   @map("user_id") @db.Uuid
  position  Int? // of paper_author, one account per position; null when a person accepted someone the record does not list
  source    String // CHECK: ORCID, NAME, REVIEW, SUBMITTER, CO_AUTHOR
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  @@id([paperId, userId], map: "paper_authorship_pkey")
  @@unique([paperId, position], map: "paper_authorship_paper_id_position_key")
  @@index([userId, createdAt], map: "paper_authorship_user_id_created_at_idx")
  @@map("paper_authorship")
  @@schema("public")
}

// The platform admins' queue (task-114). One open item per thing and reason.
model PaperReviewItem {
  id           String    @id @default(uuid(7)) @db.Uuid
  reason       String // CHECK: AUTHOR_UNCLEAR, COMMUNITY_CHECK, REPORT, OBJECTION
  submissionId String?   @map("submission_id") @db.Uuid // AUTHOR_UNCLEAR, COMMUNITY_CHECK
  paperId      String?   @map("paper_id") @db.Uuid // REPORT, OBJECTION
  decision     String? // CHECK: ACCEPTED, REFUSED, DISMISSED, HIDDEN, WITHDRAWN; null = open
  note         String? // required to refuse, hide or withdraw
  decidedById  String?   @map("decided_by_id") @db.Uuid
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)
  decidedAt    DateTime? @map("decided_at") @db.Timestamptz(3)

  @@index([submissionId], map: "paper_review_item_submission_id_idx")
  @@index([paperId], map: "paper_review_item_paper_id_idx")
  @@index([decidedById], map: "paper_review_item_decided_by_id_idx")
  @@map("paper_review_item")
  @@schema("public")
}

// A report by a reader (task-118). The reporter is never shown to the author.
model PaperReport {
  paperId    String   @map("paper_id") @db.Uuid
  reporterId String   @map("reporter_id") @db.Uuid
  reason     String // CHECK: WRONG_AUTHOR, NO_RIGHTS, SPAM, COPIED, OTHER
  detail     String   @default("")
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  @@id([paperId, reporterId], map: "paper_report_pkey")
  @@index([reporterId], map: "paper_report_reporter_id_idx")
  @@map("paper_report")
  @@schema("public")
}

// A club's name on a paper (task-122). Public, like membership.
model PaperClub {
  paperId     String   @map("paper_id") @db.Uuid
  workspaceId String   @map("workspace_id") @db.Uuid
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  @@id([workspaceId, paperId], map: "paper_club_pkey")
  @@index([paperId], map: "paper_club_paper_id_idx")
  @@map("paper_club")
  @@schema("public")
}

// The authors of a community paper, and what each co-author answered
// (task-123). In the private schema: it holds the email
// address the uploader typed, which no other user may ever see.
model PaperCoAuthor {
  id           String    @id @default(uuid(7)) @db.Uuid
  submissionId String    @map("submission_id") @db.Uuid
  position     Int // of the author in the paper
  name         String // moved to paper_author on acceptance
  email        String? // lower-cased; null for the uploader
  tokenHash    Bytes?    @unique(map: "paper_co_author_token_hash_key") @map("token_hash") // set when the email is sent
  answer       String? // CHECK: CONFIRMED, OBJECTED; null = not answered
  sentAt       DateTime? @map("sent_at") @db.Timestamptz(3)
  remindedAt   DateTime? @map("reminded_at") @db.Timestamptz(3) // at most one reminder
  answeredAt   DateTime? @map("answered_at") @db.Timestamptz(3)
  createdAt    DateTime  @default(now()) @map("created_at") @db.Timestamptz(3)

  @@unique([submissionId, position], map: "paper_co_author_submission_id_position_key")
  @@map("paper_co_author")
  @@schema("private")
}

// "Never email me again", also for people with no account (task-123)
model EmailBlock {
  emailHash Bytes    @id(map: "email_block_pkey") @map("email_hash") // HMAC with a secret: a plain hash of an address can be guessed
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)

  @@map("email_block")
  @@schema("private")
}
```

**Columns `paper` gains**

| Column                                                     | Values                                                                                                                                                                     | Task               |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------- |
| `origin`                                                   | `CATALOG` (default) or `COMMUNITY`. `paper_identifier_check` becomes `doi IS NOT NULL OR arxiv_id IS NOT NULL OR origin = 'COMMUNITY'`                                     | task-119           |
| `type`, `type_checked_at`                                  | `PUBLISHED_PAPER`, `PREPRINT`, `REPORT`, `THESIS`, `OTHER` (not a paper); null when unknown. Readers' label is worked out from it, and from `origin` for a community paper | task-115           |
| `state`, `state_note`, `state_at`                          | `ACTIVE` (default), `HIDDEN`, `WITHDRAWN`; the public note and its date                                                                                                    | task-118           |
| `language`, `english_summary`                              | From the form                                                                                                                                                              | task-119           |
| `pdf_file_id`, `pdf_access`, `pdf_workspace_id`, `license` | `EVERYONE`, `SIGNED_IN` or `CLUB` (then the club)                                                                                                                          | task-119, task-121 |

**The label of a paper with an id** comes from its record:

| Record                                                                                                                                         | Label                |
| :--------------------------------------------------------------------------------------------------------------------------------------------- | :------------------- |
| Crossref `journal-article`, `proceedings-article`, `book-chapter`, `book`, `monograph`                                                         | `PUBLISHED`          |
| Crossref `posted-content`, `report`, `dissertation`; arXiv only; any paper from a DataCite repository such as Zenodo, whatever it calls itself | `NOT_REVIEWED`       |
| `dataset`, `software`, `collection` and the like                                                                                               | Refused: not a paper |

Papers saved before task-115 are asked for once by a sweep, 50 DOIs in one Crossref request, and show no label until then. Records from SSRN, Zenodo, figshare, OSF and arXiv are never `PUBLISHED_PAPER`: Crossref records 242,108 SSRN preprints as journal articles.

Raw SQL for the migrations: every CHECK named above, plus

- `paper_submission_community_check`: a `COMMUNITY` row has its title, type, language and rights date, and its PDF unless it is `REFUSED`; an `IDENTIFIER` row has its paper. A `CANCELLED` row has none of them.
- `paper_submission_refusal_check` and `paper_review_item_decided_check`: a reason exactly when refused; `decision` and `decided_at` set together.
- `paper_review_item_one_subject_check`: `num_nonnulls(submission_id, paper_id) = 1`.
- Partial unique indexes: one open item per `(submission_id)` and per `(paper_id, reason)` `WHERE decision IS NULL`; one submission per `(submitter_id, paper_id)` `WHERE status NOT IN ('REFUSED', 'CANCELLED')`.
- Partial index `paper_review_item (created_at, id) WHERE decision IS NULL`: the queue, oldest first.
- A new file purpose, `PUBLIC_PAPER_PDF` (PDF, 50 MB), with no workspace. A club's draft that its author publishes is **copied** to it, so the public paper does not depend on the club's file, and nothing else of the club's goes with it.

### Who can read and write (row-level security)

| Table                               | Read                                                                                                                                                            | Write                                                                                                                                                         |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `paper_submission`                  | Its submitter; platform admins (`app.is_platform_admin()`, a new `SECURITY DEFINER` function); in the club's scope, its moderators while it is in `CLUB_REVIEW` | Its submitter inserts it in their own name. Checks and decisions change it through `SECURITY DEFINER` functions, so a submitter cannot accept their own paper |
| `paper_authorship`                  | Everyone                                                                                                                                                        | The same functions; the user deletes their own row                                                                                                            |
| `paper_review_item`, `paper_report` | Platform admins; a reporter their own report                                                                                                                    | Reports in the reader's own name                                                                                                                              |
| `paper_club`                        | Everyone                                                                                                                                                        | The same functions; the club's admins delete a row in scope                                                                                                   |

`paper_submission` and `paper_club` carry `workspace_id`, so they are tenant tables with forced RLS, and `row-level-security.e2e-spec.ts` covers them.

### Papers and achievements

A paper on a profile and a `PUBLICATION` achievement are two different claims: "I wrote this" and "my institution confirms it". Nobody types the same paper twice:

- `achievement` gains `paper_id`, unique with `user_id`. "Ask your institution to verify" on a paper on your profile makes the achievement from it: title, year and link are filled in.
- A new `PUBLICATION` whose link is a DOI or arXiv id of a paper already on the profile is linked to it.
- The profile shows the paper once, with "Verified by AUB" when its achievement is verified. The ranking keeps counting verified achievements only, so adding papers does not raise an institution.

### Not decided here

- **Account deletion.** What happens to a public PDF when its uploader deletes their account goes with task-76. Nothing deletes accounts yet.
- **Full text and public chunks** wait for Moustafa's answer on embeddings without a tenant (task-53, task-125).
