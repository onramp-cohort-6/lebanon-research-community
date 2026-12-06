# Database design: what the frontend needs

This extends the data model in `PROJECT_CONTEXT.md` §6 (42 tables) with the tables and columns the current frontend relies on. Every shape referenced here already exists as a Zod schema in `packages/contracts`, and every endpoint already has a mock in `apps/web/lib/mock-api/`. Nothing is migrated yet: this is the plan the backend implements against. Read `docs/schema-review.md` first; its rules (scoped repositories, `workspaceId` on every private table, raw SQL for pgvector and partial indexes) apply to everything below.

**Totals:** 42 tables in the spec, minus `OrganizationUnit` (folded into a self-referencing `Organization`, see §8), plus 8 new ones, for 49. Fourteen spec tables get new columns or constraints. The organization tree is in §8; the MCP server plan is in §9.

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

| Table                    | Change                                                                                                                                                      | Why                                                                                                                                                                                                                                                                                       |
| :----------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Paper` (public catalog) | Add `takeaway` text, `citationCount` int (nullable), and `embedding vector(1024)` with an HNSW cosine index                                                 | Plain-words search, similar papers and recommendations run on the public catalog. They use one abstract-level vector per paper, never the private `PaperChunk` rows.                                                                                                                      |
| `ResearcherProfile`      | Add `embedding vector(1024)` with an HNSW index                                                                                                             | Collaborator matching. Built from interests and verified achievements only.                                                                                                                                                                                                               |
| `Workspace`              | Add `aiMonthlyLimit` int, default 1000; `externalAiBlocked` boolean, default false                                                                          | The club quota shown in the usage meter (hourly per-member limits stay in Redis). A lab admin blocks MCP clients for the whole workspace with one flag (§9). A lab's `organizationId` can point at any node of the tree, such as a department (§8).                                       |
| `PaperChat`              | Add `scope` (`PAPER`, `LIBRARY`); `workspacePaperId` becomes nullable; `CHECK (scope = 'PAPER') = (workspacePaperId IS NOT NULL)`                           | "Ask the library" is a chat across all of a club's papers, not just one.                                                                                                                                                                                                                  |
| `ChatCitation`           | Add `workspacePaperId`                                                                                                                                      | In a library chat, the citations in one answer can point at different papers.                                                                                                                                                                                                             |
| `ChatMessage`            | Add `grounded` boolean                                                                                                                                      | Records answers where no passage was close enough. The UI labels these "No source found".                                                                                                                                                                                                 |
| `Post`                   | Add `aiAssisted` boolean                                                                                                                                    | Records when the author used AI writing help. `authorOrganizationId` can point at any node of the tree, so a faculty or department posts as itself (§8).                                                                                                                                  |
| `Achievement`            | Add `source` (`MANUAL`, `AI_EXTRACTED`), `submittedAt`, `reviewedById` (FK → User, SetNull) and `reviewedAt`; index `(organizationId, status, submittedAt)` | `source` records entries filled from a CV; **the pasted CV text is never stored.** The review columns power the verification queue (oldest first) and its history (who decided, when). `organizationId` can be a faculty or department (§8). Each decision also writes an `AuditLog` row. |
| `Collection`             | Partial unique index `(userId) WHERE isDefault`                                                                                                             | One default "Reading list" per user.                                                                                                                                                                                                                                                      |
| `Organization`           | Add `parentId` (self FK, nullable), `isPartOfParent` boolean, `depth`; `kind` gains `FACULTY`, `SCHOOL`, `DEPARTMENT`, `DIVISION`                           | Organizations form a tree. A faculty or department is a node flagged as part of its parent rather than a separate organization (§8).                                                                                                                                                      |
| `OrganizationUnit`       | **Removed**                                                                                                                                                 | Folded into `Organization`: one tree instead of two tables (§8).                                                                                                                                                                                                                          |
| `Affiliation`            | Drop `unitId`                                                                                                                                               | `organizationId` points at the most specific node (the department); its ancestors give the faculty and university.                                                                                                                                                                        |
| `McpClient`              | Add `oauthClientId` (unique), `redirectUris` text[], `lastUsedAt`                                                                                           | The OAuth registration of a connected assistant (§9).                                                                                                                                                                                                                                     |
| `McpWorkspaceGrant`      | Drop `blockedByAdmin`                                                                                                                                       | Replaced by `Workspace.externalAiBlocked`: a lab admin should not have to edit every member's grant.                                                                                                                                                                                      |
| `AuditLog`               | Add `mcpClientId` (nullable, SetNull)                                                                                                                       | Records which assistant made a tool call.                                                                                                                                                                                                                                                 |

## 4. Endpoint to table map

AI endpoints, plus the verification queue that needed new columns.

| Endpoint (mocked today)                  | Contract                                | Reads                                                                                                      | Writes                                                                                                |
| :--------------------------------------- | :-------------------------------------- | :--------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| `GET /papers/:id/ai/:mode`               | `paper-summary.response`                | `PublicPaperSummary`                                                                                       | `PublicPaperSummary` on a cache miss, `AiRun`                                                         |
| `GET /papers/:id/ai/terms`               | `key-term-list.response`                | `PublicPaperSummary` (kind `KEY_TERMS`)                                                                    | as above                                                                                              |
| `POST /papers/semantic-search`           | `paper-semantic-search.*`               | `Paper.embedding`                                                                                          | `AiRun` (embedding call)                                                                              |
| `GET /me/digest`                         | `feed-digest.response`                  | `FeedDigest`                                                                                               | (job) `FeedDigest`, `AiRun`                                                                           |
| `GET /me/recommendations`                | `recommendation-list.response`          | `Recommendation`, `Paper`                                                                                  | (job) `Recommendation`                                                                                |
| `GET /me/collaborators`                  | `collaborator-suggestion-list.response` | `CollaboratorSuggestion`, `ResearcherProfile`                                                              | (job) `CollaboratorSuggestion`                                                                        |
| `POST /ai/post-assist`                   | `post-assist.*`                         | `Paper` (FROM_PAPER only)                                                                                  | `AiRun`                                                                                               |
| `POST /ai/post-tags`                     | `post-tag-suggestion.*`                 | `Topic`                                                                                                    | `AiRun`                                                                                               |
| `GET /workspaces/:id/sessions/:sid/prep` | `session-prep.response`                 | `SessionPrep`, `ClubSession`, `PaperChunk`                                                                 | `SessionPrep`, `AiRun`                                                                                |
| `POST /workspaces/:id/ask`               | `library-ask.*`                         | `PaperChunk` (filtered by `workspaceId`)                                                                   | `PaperChat`, `ChatMessage`, `ChatCitation`, `AiRun`                                                   |
| `GET /workspaces/:id/ai/usage`           | `ai-usage.response`                     | `AiRun`, `Workspace.aiMonthlyLimit`                                                                        | —                                                                                                     |
| `GET /achievements/verification-queue`   | `verification-queue.*`                  | `Achievement` whose `organizationId` is a node the caller manages (403 if none; §8), `User`, `Affiliation` | —                                                                                                     |
| `PATCH /achievements/:id/review`         | `achievement-review.request`            | `OrganizationAdmin`, `Achievement`                                                                         | `Achievement` (status, `reviewedById`, `reviewedAt`, reason), `AuditLog`, `Notification` to the owner |
| `POST /me/achievements/extract`          | `achievement-extract.*`                 | —                                                                                                          | `AiRun` only                                                                                          |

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
  Organization |o--o{ Organization : "parent of"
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
    bool isPrimary "one primary per user"
  }
  Organization {
    uuid id PK
    uuid parentId FK "NEW column: null = top of a tree"
    text name
    text shortName
    text kind "UNIVERSITY, COMPANY, RESEARCH_CENTRE, NGO, GOVERNMENT, FACULTY, SCHOOL, DEPARTMENT, DIVISION"
    bool isPartOfParent "NEW column: true = part of its parent, not a separate organization"
    smallint depth "NEW column: 0 to 5"
  }
  OrganizationAdmin {
    uuid organizationId PK "FK Organization, any node"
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
    bool externalAiBlocked "NEW column: blocks MCP clients"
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
  }
  McpWorkspaceGrant {
    uuid clientId PK "FK McpClient"
    uuid workspaceId PK "FK Workspace"
  }
```

## 8. The organization tree

Organizations form a **tree**. Every node is a row in the one `Organization` table with a `parentId`: universities, companies, research centres and NGOs, and also their faculties, schools, departments and divisions. A flag, `isPartOfParent`, says what a child node is:

- **`isPartOfParent = true`**: the node is a part of its parent, not a separate organization. A faculty is part of its university; a department is part of its faculty or company.
- **`isPartOfParent = false`**: the node is an organization in its own right that sits under another, such as a subsidiary under a holding company or a separately run institute under a university.

```
AUB                                   UNIVERSITY       top of the tree
├── Faculty of Arts and Sciences      FACULTY          part of AUB
│   ├── Dept. of Computer Science     DEPARTMENT       part of FAS
│   └── Dept. of Physics              DEPARTMENT       part of FAS
└── Faculty of Medicine               FACULTY          part of AUB

Cedar Holding (example)               COMPANY          top of the tree
└── Cedar Analytics                   COMPANY          own organization, under Cedar Holding
    └── Research and Development      DIVISION         part of Cedar Analytics
        └── Quant Research            DEPARTMENT       part of R&D
```

This replaces the spec's separate `OrganizationUnit` table: one table and one set of rules cover every level, and a node can be re-parented or have children of its own without changing tables.

### What the flag changes

A node's **home organization** is found by walking up while `isPartOfParent` is true; the first node where it is false (or the top of the tree) is the home. Dept. of Computer Science → FAS → **AUB**. Quant Research → R&D → **Cedar Analytics**.

| Behaviour            | Part of its parent (`true`)                                           | Own organization (`false`)                                          |
| :------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------ |
| Name shown           | With the path up to its home: "Dept. of Computer Science · FAS · AUB" | On its own, with "Part of Cedar Holding" underneath                 |
| Directory and search | Listed on its home organization's page, not as a separate entry       | Listed as an organization                                           |
| Admins               | Admins of the parent and above also manage it                         | Has its own admins; the parent's admins do not manage it            |
| Created by           | An admin who manages the parent, at once                              | A request approved by a platform admin, as for any new organization |

### What any node can do

| Need                | How                                                                                                                     |
| :------------------ | :---------------------------------------------------------------------------------------------------------------------- |
| Post as a faculty   | `Post.authorOrganizationId` = the faculty. The card shows "Faculty of Arts and Sciences · AUB".                         |
| Faculty admins      | `OrganizationAdmin` rows on the faculty.                                                                                |
| Verify achievements | A researcher asks any node (`Achievement.organizationId`). The mark reads "Verified by Dept. of Computer Science, AUB". |
| Affiliation         | `Affiliation.organizationId` points at the most specific node. "Everyone at AUB" is every affiliation in AUB's scope.   |
| Labs                | A `LAB` workspace points at any node ("AUB AI & Data Science Lab", in Computer Science).                                |

### The admin rule

An admin of a node manages that node **and every node below it that is part of it**, following `isPartOfParent = true` links down. The walk stops at a node that is its own organization.

- An AUB admin manages AUB, both faculties and all their departments: post as any of them, verify anything sent to any of them, add, rename and move parts.
- An FAS admin manages FAS, Computer Science and Physics, but not AUB or the Faculty of Medicine.
- A Cedar Holding admin does **not** manage Cedar Analytics, which has its own admins. A Cedar Analytics admin manages R&D and Quant Research.
- The verification queue shows each admin the entries sent to any node they manage.

### Integrity rules

- **The flag needs a parent:** `CHECK (NOT "isPartOfParent" OR "parentId" IS NOT NULL)`.
- **Depth:** `CHECK (depth BETWEEN 0 AND 5)`. The service sets `depth = parent.depth + 1`.
- **No cycles.** Moving a node runs in one transaction: lock it (`SELECT … FOR UPDATE`), check that the new parent is not inside its own subtree, then update `parentId` and the subtree's `depth`. Only an admin who manages both the node and the new parent may move it.
- **Changing the flag** changes who manages the node, so only a platform admin or an admin of the node's new home may do it, and it writes an `AuditLog` row.
- **Unique names among siblings:** `UNIQUE NULLS NOT DISTINCT ("parentId", name)` (Postgres 15 and later).
- **Deleting:** `onDelete: Restrict` on `parentId` and every reference. A node with children, people, posts or labs is moved or renamed, not deleted.

### Queries

Trees are shallow (six levels at most, tens of nodes per organization), so recursive SQL is enough; no closure table or `ltree`.

```sql
-- Every node an admin manages: their node and its parts, recursively
WITH RECURSIVE scope AS (
  SELECT id FROM organization WHERE id = $nodeId
  UNION ALL
  SELECT o.id FROM organization o
  JOIN scope s ON o.parent_id = s.id
  WHERE o.is_part_of_parent
)
SELECT id FROM scope;
```

The reverse check ("may this user post as this node?") walks up from the node through `parentId` while `isPartOfParent` is true, and looks for an `OrganizationAdmin` row on any node of that path. Index: `(parentId)` on `Organization`; `OrganizationAdmin` keeps its `(organizationId, userId)` key plus `(userId)`.

### Endpoints and contracts (not built yet)

| Endpoint                           | Who                     | Does                                                            |
| :--------------------------------- | :---------------------- | :-------------------------------------------------------------- |
| `GET /organizations`               | Anyone                  | The directory: top-level and own organizations only             |
| `GET /organizations/:id`           | Anyone                  | One node with its `path` up to its home and its direct children |
| `POST /organizations/:id/children` | Admin who manages `:id` | Adds a part at once, or requests an own organization under it   |
| `PATCH /organizations/:id`         | Admin who manages `:id` | Renames it, or moves it under a node they also manage           |
| `DELETE /organizations/:id`        | Admin who manages `:id` | Only when nothing references it                                 |
| `PUT /organizations/:id/admins`    | Admin who manages `:id` | Grants or removes admins on that node                           |

Contract changes, when built: `parentId`, `kind`, `isPartOfParent` and `path` (`{ id, name, shortName }[]`, from the home organization down to the node) on the organization response; the same `path` on the organization variant of `PostAuthor`, on achievement institutions and on affiliations, so the UI can print "Dept. of Computer Science · FAS · AUB". The frontend does not show the tree yet.

**Naming note:** the starter's existing `Organization` model in `schema.prisma` is its tenant model (orgs and roles, `User.organizationId`). CedarScholar's organization tree is a different idea; when it is built, keep it as its own model so the starter's tenant rule ("filter by `organizationId`") is not confused with "belongs to AUB".

### Prisma draft

```prisma
enum OrganizationKind {
  UNIVERSITY
  COMPANY
  RESEARCH_CENTRE
  NGO
  GOVERNMENT
  FACULTY
  SCHOOL
  DEPARTMENT
  DIVISION

  @@schema("public")
}

model Organization {
  id             String           @id @default(uuid())
  parentId       String?
  kind           OrganizationKind
  isPartOfParent Boolean          @default(false) // CHECK: requires parentId
  name           String
  shortName      String?
  depth          Int              @default(0) @db.SmallInt // CHECK 0..5
  createdAt      DateTime         @default(now())
  updatedAt      DateTime         @updatedAt

  parent   Organization?  @relation("OrganizationTree", fields: [parentId], references: [id], onDelete: Restrict)
  children Organization[] @relation("OrganizationTree")
  admins   OrganizationAdmin[]

  @@index([parentId])
  @@schema("public")
}
```

The two `CHECK`s and the `NULLS NOT DISTINCT` sibling index are not expressible in Prisma; they go in the migration the same way as the pgvector and partial indexes in `docs/schema-review.md`.

## 9. MCP server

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
enum McpTokenKind {
  ACCESS
  REFRESH

  @@schema("private")
}

model McpToken {
  id        String       @id @default(uuid())
  clientId  String
  kind      McpTokenKind
  tokenHash String       @unique // SHA-256 of the token; the token itself is never stored
  scopes    String[]
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime     @default(now())

  client McpClient @relation(fields: [clientId], references: [id], onDelete: Cascade)

  @@index([clientId])
  @@schema("private")
}
```

`McpToken` lives in the `private` schema next to `Session` and `MagicLink`, because it holds credentials.
