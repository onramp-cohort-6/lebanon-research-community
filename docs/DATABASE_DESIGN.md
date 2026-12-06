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

## 7. ER diagrams

All 49 tables, split into four views so each one stays readable. A table that appears in two views (for example `User` or `Paper`) is the same table; only its key columns are repeated. Columns marked `FK` that point at a table drawn in another view are labelled with that table's name.

Notation: `||--o{` is one-to-many, `||--o|` is one-to-zero-or-one, `}o--o{` is many-to-many through a join table. Tables new in this document are tagged `NEW` in their first column comment.

**One deviation from spec §6:** `Collection` is drawn as a user's reading list of public papers (`CollectionPaper → Paper`), which is how the frontend uses it. The spec placed collections inside a workspace. If the team also wants folders inside a club's library, that is a separate `WorkspaceFolder` table, not a change to `Collection`.

### 7.1 People, institutions and achievements

```mermaid
erDiagram
  User ||--o| ResearcherProfile : "has"
  User ||--o{ Affiliation : "holds"
  Organization ||--o{ Affiliation : "employs"
  Organization ||--o{ OrganizationUnit : "contains"
  OrganizationUnit |o--o{ Affiliation : "in unit"
  User ||--o{ OrganizationAdmin : "administers via"
  Organization ||--o{ OrganizationAdmin : "has admins"
  User ||--o{ Connection : "requests"
  User ||--o{ Connection : "receives"
  User ||--o{ ResearcherInterest : "lists"
  Subtopic ||--o{ ResearcherInterest : "chosen in"
  Topic ||--o{ Subtopic : "groups"
  User ||--o{ Achievement : "logs"
  Organization |o--o{ Achievement : "verifies"
  User |o--o{ Achievement : "reviewed by"
  User ||--o{ CollaboratorSuggestion : "gets"
  User ||--o{ CollaboratorSuggestion : "is suggested as"

  User {
    uuid id PK
    text email UK
    text name
    bool isSuperAdmin "platform moderation"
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
    uuid unitId FK "nullable"
    bool isPrimary "one primary per user"
  }
  Organization {
    uuid id PK
    text name
    text shortName
    text kind "university, research centre"
  }
  OrganizationUnit {
    uuid id PK
    uuid organizationId FK
    text name "faculty or department"
  }
  OrganizationAdmin {
    uuid organizationId PK "FK Organization"
    uuid userId PK "FK User"
  }
  Connection {
    uuid id PK
    uuid requesterId FK
    uuid addresseeId FK
    text status "PENDING, ACCEPTED, DECLINED"
  }
  Topic {
    uuid id PK
    text slug UK
    text name
  }
  Subtopic {
    uuid id PK
    uuid topicId FK
    text name
  }
  ResearcherInterest {
    uuid userId PK "FK User"
    uuid subtopicId PK "FK Subtopic"
  }
  Achievement {
    uuid id PK
    uuid userId FK
    uuid organizationId FK "nullable: self-reported"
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
    real score
    timestamptz dismissedAt
  }
```

### 7.2 Workspaces, clubs and private papers

Every table here except `Paper`, `PaperAuthor` and `PaperSubtopic` is tenant data: it carries `workspaceId`, and `workspaceId` leads its indexes.

```mermaid
erDiagram
  Organization |o--o{ Workspace : "owns (labs)"
  Workspace ||--o{ Membership : "has"
  User ||--o{ Membership : "joins"
  Workspace ||--o{ JoinRequest : "receives"
  User ||--o{ JoinRequest : "sends"
  Workspace ||--o{ Invitation : "sends"
  Workspace ||--o{ ClubRating : "is rated"
  User ||--o{ ClubRating : "rates"
  Workspace ||--o{ WorkspaceSubtopic : "tagged"
  Workspace ||--o{ ClubSession : "schedules"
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
    text kind "PERSONAL, CLUB, LAB"
    text joinPolicy "OPEN, REQUEST, INVITE"
    uuid organizationId FK "required when LAB"
    text city
    int aiMonthlyLimit "NEW column"
  }
  Membership {
    uuid workspaceId PK "FK Workspace"
    uuid userId PK "FK User"
    text role "ADMIN, MODERATOR, MEMBER"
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
    text email
    timestamptz expiresAt
  }
  ClubRating {
    uuid workspaceId PK "FK Workspace"
    uuid userId PK "FK User"
    int overall
  }
  WorkspaceSubtopic {
    uuid workspaceId PK "FK Workspace"
    uuid subtopicId PK "FK Subtopic"
  }
  ClubSession {
    uuid id PK
    uuid workspaceId FK
    uuid focusPaperId FK "WorkspacePaper, nullable"
    text title
    timestamptz startsAt
    text location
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
    vector embedding "NEW column: semantic search"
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
    uuid workspacePaperId PK "FK WorkspacePaper"
    uuid userId PK "FK User"
    uuid workspaceId FK
    int score
  }
  PaperNote {
    uuid id PK
    uuid workspaceId FK
    uuid workspacePaperId FK
    uuid userId FK
    text body
  }
```

### 7.3 Posts, reading lists and notifications

```mermaid
erDiagram
  User |o--o{ Post : "writes"
  Organization |o--o{ Post : "writes"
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
    text category
    text visibility "PUBLIC, WORKSPACE"
    uuid workspaceId FK "required when WORKSPACE"
    text body
    text attachmentType "PAPER, SESSION, ACHIEVEMENT"
    uuid attachedPaperId FK
    uuid attachedSessionId FK
    uuid attachedAchievementId FK
    bool aiAssisted "NEW column"
    timestamptz createdAt "index DESC"
  }
  PostComment {
    uuid id PK
    uuid postId FK
    uuid parentId FK "nullable"
    uuid userId FK
    text body
  }
  PostReaction {
    uuid postId PK "FK Post"
    uuid userId PK "FK User"
    text type "LIKE, CONGRATULATE"
  }
  SavedPost {
    uuid postId PK "FK Post"
    uuid userId PK "FK User"
  }
  PostTopic {
    uuid postId PK "NEW, FK Post"
    uuid topicId PK "FK Topic"
  }
  Collection {
    uuid id PK
    uuid userId FK
    text name
    bool isDefault "one default per user"
  }
  CollectionPaper {
    uuid collectionId PK "FK Collection"
    uuid paperId PK "FK Paper"
    timestamptz addedAt
  }
  Notification {
    uuid id PK
    uuid userId FK
    text kind
    text href
    bool read
    text idempotencyKey UK
  }
  AuditLog {
    uuid id PK
    uuid actorId FK
    uuid workspaceId FK "nullable"
    text action "e.g. ACHIEVEMENT_VERIFIED"
    jsonb detail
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
    jsonb blocks
  }
  PaperChat {
    uuid id PK
    uuid workspaceId FK
    uuid userId FK
    text scope "NEW column: PAPER, LIBRARY"
    uuid workspacePaperId FK "null when LIBRARY"
  }
  ChatMessage {
    uuid id PK
    uuid workspaceId FK
    uuid chatId FK
    text role "USER, ASSISTANT"
    text body
    bool grounded "NEW column"
  }
  ChatCitation {
    uuid id PK
    uuid workspaceId FK
    uuid messageId FK
    uuid workspacePaperId FK "NEW column"
    text sectionNumber
    text paragraphId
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
    real score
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
    timestamptz revokedAt
  }
  McpToolSetting {
    uuid clientId PK "FK McpClient"
    text tool PK
    bool enabled
  }
  McpWorkspaceGrant {
    uuid clientId PK "FK McpClient"
    uuid workspaceId PK "FK Workspace"
    bool blockedByAdmin
  }
```
