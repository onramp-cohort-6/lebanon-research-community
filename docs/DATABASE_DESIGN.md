# Database design: what the frontend needs

This extends the data model in `PROJECT_CONTEXT.md` §6 (42 tables) with the tables and columns the current frontend relies on. Every shape referenced here already exists as a Zod schema in `packages/contracts`, and every endpoint already has a mock in `apps/web/lib/mock-api/`. Nothing is migrated yet: this is the plan the backend implements against. Read `docs/schema-review.md` first; its rules (scoped repositories, `workspaceId` on every private table, raw SQL for pgvector and partial indexes) apply to everything below.

**Totals:** 42 tables in the spec, plus 7 new ones, for 49. Nine spec tables get new columns.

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

| Column                        | Type                                          | Notes                                                                          |
| :---------------------------- | :-------------------------------------------- | :----------------------------------------------------------------------------- |
| `id`                          | uuid PK                                       |                                                                                |
| `feature`                     | enum `AiFeature`                              | Same values as `ai-feature.schema.ts`                                          |
| `userId`                      | uuid FK → User, SetNull                       | Null for scheduled jobs                                                        |
| `workspaceId`                 | uuid FK → Workspace, nullable                 | Set for every call made inside a workspace; this is what the club quota counts |
| `model`, `promptVersion`      | text                                          | Lets a prompt change be traced to a cost or quality change                     |
| `inputTokens`, `outputTokens` | int                                           |                                                                                |
| `costMicros`                  | bigint                                        | Cost in millionths of a dollar                                                 |
| `latencyMs`                   | int                                           |                                                                                |
| `status`                      | enum `OK`, `ERROR`, `RATE_LIMITED`, `REFUSED` |                                                                                |
| `createdAt`                   | timestamptz                                   |                                                                                |

Indexes: `(workspaceId, createdAt)` for the monthly meter, `(userId, createdAt)`, `(feature, createdAt)`. Future trigger: partition by month once the table passes about 10 million rows.

### Shared caches

**`PublicPaperSummary`** — AI reading help on the public paper page.

- Columns: `paperId` (FK → Paper, Cascade), `kind` (`SUMMARY`, `PLAIN_ENGLISH`, `TECHNICAL`, `GAPS`, `KEY_TERMS`), `promptVersion`, `content` jsonb (blocks with points and cited sections, or the list of terms), `model`, `generatedAt`.
- Key: `UNIQUE(paperId, kind, promptVersion)`.
- Kept separate from the spec's workspace `PaperSummary` on purpose. The public table has no `workspaceId` and no RLS, and it can never hold text from a private copy.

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

- Columns: `userId`, `paperId`, `reason` text (shown in the UI as written), `score` real, `source` (`SIMILAR_TO_LIST`, `CLUB_ACTIVITY`, `CONNECTION_AUTHOR`, `TOPIC`), `generatedAt`.
- PK `(userId, paperId)`. Works with the spec's `RecommendationFeedback`; a dismissed paper is not suggested again.

**`CollaboratorSuggestion`**

- Columns: `userId`, `suggestedUserId`, `reason`, `sharedTopicIds` uuid[], `score`, `generatedAt`, `dismissedAt` (nullable).
- PK `(userId, suggestedUserId)`. `CHECK (userId <> suggestedUserId)`.
- Built only from public data: interests, verified achievements, public posts and public club memberships.

### Topics on posts

**`PostTopic`** — PK `(postId, topicId)`. Filled from the AI type and topic suggestion once the author accepts it, or picked by hand. It feeds the digest and the feed ranking.

## 3. Changes to spec tables

| Table                    | Change                                                                                                                                                      | Why                                                                                                                                                                                                                                 |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Paper` (public catalog) | Add `takeaway` text, `citationCount` int (nullable), and `embedding vector(1024)` with an HNSW cosine index                                                 | Plain-words search, similar papers and recommendations run on the public catalog. They use one abstract-level vector per paper, never the private `PaperChunk` rows.                                                                |
| `ResearcherProfile`      | Add `embedding vector(1024)` with an HNSW index                                                                                                             | Collaborator matching. Built from interests and verified achievements only.                                                                                                                                                         |
| `Workspace`              | Add `aiMonthlyLimit` int, default 1000                                                                                                                      | The club quota shown in the usage meter. Hourly per-member limits stay in Redis, as the spec says.                                                                                                                                  |
| `PaperChat`              | Add `scope` (`PAPER`, `LIBRARY`); `workspacePaperId` becomes nullable; `CHECK (scope = 'PAPER') = (workspacePaperId IS NOT NULL)`                           | "Ask the library" is a chat across all of a club's papers, not just one.                                                                                                                                                            |
| `ChatCitation`           | Add `workspacePaperId`                                                                                                                                      | In a library chat, the citations in one answer can point at different papers.                                                                                                                                                       |
| `ChatMessage`            | Add `grounded` boolean                                                                                                                                      | Records answers where no passage was close enough. The UI labels these "No source found".                                                                                                                                           |
| `Post`                   | Add `aiAssisted` boolean                                                                                                                                    | Records when the author used AI writing help.                                                                                                                                                                                       |
| `Achievement`            | Add `source` (`MANUAL`, `AI_EXTRACTED`), `submittedAt`, `reviewedById` (FK → User, SetNull) and `reviewedAt`; index `(organizationId, status, submittedAt)` | `source` records entries filled from a CV; **the pasted CV text is never stored.** The review columns power the verification queue (oldest first) and its history (who decided, when). Each decision also writes an `AuditLog` row. |
| `Collection`             | Partial unique index `(userId) WHERE isDefault`                                                                                                             | One default "Reading list" per user.                                                                                                                                                                                                |

## 4. Endpoint to table map

AI endpoints, plus the verification queue that needed new columns.

| Endpoint (mocked today)                  | Contract                                | Reads                                                                                                                        | Writes                                                                                                |
| :--------------------------------------- | :-------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `GET /papers/:id/ai/:mode`               | `paper-summary.response`                | `PublicPaperSummary`                                                                                                         | `PublicPaperSummary` on a cache miss, `AiRun`                                                         |
| `GET /papers/:id/ai/terms`               | `key-term-list.response`                | `PublicPaperSummary` (kind `KEY_TERMS`)                                                                                      | as above                                                                                              |
| `POST /papers/semantic-search`           | `paper-semantic-search.*`               | `Paper.embedding`                                                                                                            | `AiRun` (embedding call)                                                                              |
| `GET /me/digest`                         | `feed-digest.response`                  | `FeedDigest`                                                                                                                 | (job) `FeedDigest`, `AiRun`                                                                           |
| `GET /me/recommendations`                | `recommendation-list.response`          | `Recommendation`, `Paper`                                                                                                    | (job) `Recommendation`                                                                                |
| `GET /me/collaborators`                  | `collaborator-suggestion-list.response` | `CollaboratorSuggestion`, `ResearcherProfile`                                                                                | (job) `CollaboratorSuggestion`                                                                        |
| `POST /ai/post-assist`                   | `post-assist.*`                         | `Paper` (FROM_PAPER only)                                                                                                    | `AiRun`                                                                                               |
| `POST /ai/post-tags`                     | `post-tag-suggestion.*`                 | `Topic`                                                                                                                      | `AiRun`                                                                                               |
| `GET /workspaces/:id/sessions/:sid/prep` | `session-prep.response`                 | `SessionPrep`, `ClubSession`, `PaperChunk`                                                                                   | `SessionPrep`, `AiRun`                                                                                |
| `POST /workspaces/:id/ask`               | `library-ask.*`                         | `PaperChunk` (filtered by `workspaceId`)                                                                                     | `PaperChat`, `ChatMessage`, `ChatCitation`, `AiRun`                                                   |
| `GET /workspaces/:id/ai/usage`           | `ai-usage.response`                     | `AiRun`, `Workspace.aiMonthlyLimit`                                                                                          | —                                                                                                     |
| `GET /achievements/verification-queue`   | `verification-queue.*`                  | `Achievement` filtered by an `organizationId` the caller holds in `OrganizationAdmin` (403 otherwise), `User`, `Affiliation` | —                                                                                                     |
| `PATCH /achievements/:id/review`         | `achievement-review.request`            | `OrganizationAdmin`, `Achievement`                                                                                           | `Achievement` (status, `reviewedById`, `reviewedAt`, reason), `AuditLog`, `Notification` to the owner |
| `POST /me/achievements/extract`          | `achievement-extract.*`                 | —                                                                                                                            | `AiRun` only                                                                                          |

## 5. Privacy rules that are specific to AI

- **Retrieval stays inside the tenant.** Every vector query on `PaperChunk` filters by `workspaceId`; "Ask the library" never searches another club's papers. This is the same rule as the spec's rule 5.1, applied to retrieval.
- **Public AI uses public data only.** `PublicPaperSummary`, `Paper.embedding`, recommendations and collaborator suggestions are built only from the public catalog and public profiles.
- **Club posts stay in the club.** A digest includes club posts only for that club's members, and a post's topics inherit its visibility.
- **Nothing private is used for training or kept longer than needed.** Prompts and responses are not logged. CV text is not stored. (The privacy-page wording that promises this still needs team sign-off.)

## 6. Prisma draft for the new AI tables

```prisma
enum AiFeature {
  PAPER_SUMMARY
  PAPER_QUESTION
  LIBRARY_QUESTION
  SEMANTIC_SEARCH
  DIGEST
  POST_ASSIST
  SESSION_PREP
  ACHIEVEMENT_EXTRACT

  @@schema("public")
}

enum AiRunStatus {
  OK
  ERROR
  RATE_LIMITED
  REFUSED

  @@schema("public")
}

model AiRun {
  id            String      @id @default(uuid())
  feature       AiFeature
  userId        String?
  workspaceId   String?
  model         String
  promptVersion String
  inputTokens   Int
  outputTokens  Int
  costMicros    BigInt
  latencyMs     Int
  status        AiRunStatus
  createdAt     DateTime    @default(now())

  user      User?      @relation(fields: [userId], references: [id], onDelete: SetNull)
  workspace Workspace? @relation(fields: [workspaceId], references: [id], onDelete: Cascade)

  @@index([workspaceId, createdAt])
  @@index([userId, createdAt])
  @@index([feature, createdAt])
  @@schema("public")
}

model PublicPaperSummary {
  id            String   @id @default(uuid())
  paperId       String
  kind          String // SUMMARY | PLAIN_ENGLISH | TECHNICAL | GAPS | KEY_TERMS
  promptVersion String
  content       Json
  model         String
  generatedAt   DateTime @default(now())

  paper Paper @relation(fields: [paperId], references: [id], onDelete: Cascade)

  @@unique([paperId, kind, promptVersion])
  @@schema("public")
}

model SessionPrep {
  id            String   @id @default(uuid())
  workspaceId   String
  sessionId     String
  promptVersion String
  overview      String   @db.Text
  questions     Json
  readingGuide  Json
  model         String
  generatedAt   DateTime @default(now())

  workspace Workspace   @relation(fields: [workspaceId], references: [id], onDelete: Cascade)
  session   ClubSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)

  @@unique([sessionId, promptVersion])
  @@index([workspaceId, sessionId])
  @@schema("public")
}

model FeedDigest {
  id               String   @id @default(uuid())
  userId           String
  periodStart      DateTime @db.Date
  basedOnPostCount Int
  points           Json
  model            String
  generatedAt      DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([userId, periodStart])
  @@schema("public")
}

model Recommendation {
  userId      String
  paperId     String
  reason      String
  score       Float
  source      String // SIMILAR_TO_LIST | CLUB_ACTIVITY | CONNECTION_AUTHOR | TOPIC
  generatedAt DateTime @default(now())

  user  User  @relation(fields: [userId], references: [id], onDelete: Cascade)
  paper Paper @relation(fields: [paperId], references: [id], onDelete: Cascade)

  @@id([userId, paperId])
  @@index([paperId])
  @@schema("public")
}

model CollaboratorSuggestion {
  userId          String
  suggestedUserId String
  reason          String
  sharedTopicIds  String[]
  score           Float
  generatedAt     DateTime  @default(now())
  dismissedAt     DateTime?

  user      User @relation("SuggestionsFor", fields: [userId], references: [id], onDelete: Cascade)
  suggested User @relation("SuggestedAs", fields: [suggestedUserId], references: [id], onDelete: Cascade)

  @@id([userId, suggestedUserId])
  @@index([suggestedUserId])
  @@schema("public")
  // CHECK (user_id <> suggested_user_id) added in raw SQL
}

model PostTopic {
  postId  String
  topicId String

  post  Post  @relation(fields: [postId], references: [id], onDelete: Cascade)
  topic Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@id([postId, topicId])
  @@index([topicId])
  @@schema("public")
}
```

Some columns typed as `String` above (`kind`, `source`) should become Prisma enums once the team settles the values. They are strings here only to keep the draft short.
