# Architecture

The product, the tenant model and the privacy rules are described in [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md). Code conventions are in [`AGENTS.md`](AGENTS.md). Proposed schema changes are in [`docs/schema-review.md`](docs/schema-review.md).

## Local runtime

| Service       | How it runs                                               | Port (host) |
| :------------ | :-------------------------------------------------------- | :---------- |
| `postgres`    | `pgvector/pgvector:pg18`                                  | 5433        |
| `redis`       | `redis:8`                                                 | 6380        |
| `meilisearch` | `getmeili/meilisearch:v1.60.2` (pinned by digest)         | 7700        |
| `mailpit`     | `axllent/mailpit:v1`                                      | 8025, 1025  |
| `storage`     | `rustfs/rustfs:1.0.7` (S3-compatible, pinned by digest)   | 9000, 9001  |
| `migrate`     | api image, one-shot (`app` profile)                       | –           |
| `api`         | `apps/api/Dockerfile`, NestJS (`app` profile)             | 3001        |
| `web`         | `apps/web/Dockerfile`, Next.js standalone (`app` profile) | 3000        |

## Data model

Every model in [`schema.prisma`](packages/database/prisma/schema.prisma), with its keys only. Columns, constraints and indexes are in [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md), which also describes tables that are not built yet. Table and column names are the database names. A column marked `TENANT` is the `workspace_id` that scopes a row to one workspace.

```mermaid
erDiagram
  %% ---- people and sign-in
  User {
    uuid id PK
    uuid avatar_file_id FK
  }
  ResearcherProfile {
    uuid user_id PK, FK
  }
  EmailPreference {
    uuid user_id PK, FK
  }
  EmailConsentEvent {
    uuid id PK
    uuid user_id FK
  }
  ClubUpdatesEmail {
    uuid user_id PK, FK
    date day PK
  }
  Session {
    string id PK
    uuid user_id FK
  }
  MagicLink {
    uuid id PK
    uuid user_id FK
  }
  Connection {
    uuid id PK
    uuid user_low_id FK
    uuid user_high_id FK
    uuid requester_id FK
  }
  ResearcherInterest {
    uuid user_id PK, FK
    uuid subtopic_id PK, FK
  }
  User ||--o| ResearcherProfile : "has"
  User ||--o{ ResearcherInterest : "picks"
  User ||--o| EmailPreference : "has"
  User ||--o{ EmailConsentEvent : "gave"
  User ||--o{ ClubUpdatesEmail : "gets"
  User ||--o{ Session : "signed in"
  User |o--o{ MagicLink : "for"
  User ||--o{ Connection : "low id"
  User ||--o{ Connection : "high id"
  User ||--o{ Connection : "requester"

  %% ---- institutions and achievements
  Organization {
    uuid id PK
    uuid parent_id FK
    uuid requested_by_id FK
    uuid approved_by_id FK
  }
  OrganizationUnit {
    uuid id PK
    uuid organization_id FK
    uuid parent_id FK
  }
  OrganizationAdmin {
    uuid id PK
    uuid organization_id FK
    uuid user_id FK
    uuid unit_id FK
  }
  Affiliation {
    uuid id PK
    uuid user_id FK
    uuid organization_id FK
    uuid unit_id FK
  }
  Achievement {
    uuid id PK
    uuid user_id FK
    uuid organization_id FK
    uuid unit_id FK
    uuid reviewed_by_id FK
  }
  InstitutionRanking {
    uuid organization_id PK, FK
  }
  Organization ||--o| InstitutionRanking : "ranked as"
  Organization |o--o{ Organization : "parent of"
  User |o--o{ Organization : "requested"
  User |o--o{ Organization : "approved"
  Organization ||--o{ OrganizationUnit : "has"
  OrganizationUnit |o--o{ OrganizationUnit : "parent of"
  Organization ||--o{ OrganizationAdmin : "has"
  OrganizationUnit |o--o{ OrganizationAdmin : "scopes"
  User ||--o{ OrganizationAdmin : "is"
  User ||--o{ Affiliation : "has"
  Organization ||--o{ Affiliation : "at"
  OrganizationUnit |o--o{ Affiliation : "in"
  User ||--o{ Achievement : "logs"
  Organization |o--o{ Achievement : "asked to verify"
  OrganizationUnit |o--o{ Achievement : "asked to verify"
  User |o--o{ Achievement : "reviewed"

  %% ---- files
  StoredFile {
    uuid id PK
    uuid owner_id FK
    uuid workspace_id FK "TENANT, paper PDFs only"
  }
  User ||--o{ StoredFile : "owns"
  StoredFile |o--o| User : "avatar of"

  %% ---- workspaces (the tenant)
  Workspace {
    uuid id PK "the tenant"
    uuid founder_id FK
    uuid organization_id FK
    uuid unit_id FK
  }
  Membership {
    uuid workspace_id PK, FK "TENANT"
    uuid user_id PK, FK
  }
  ClubSession {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid host_id FK
  }
  JoinRequest {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid user_id FK
    uuid decided_by_id FK
  }
  Invitation {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid user_id FK
    uuid invited_by_id FK
  }
  ClubRating {
    uuid workspace_id PK, FK "TENANT"
    uuid user_id PK, FK
  }
  Notification {
    uuid id PK
    uuid user_id FK
    uuid workspace_id FK "TENANT, nullable"
  }
  AuditLog {
    uuid id PK
    uuid actor_id FK
    uuid workspace_id FK "TENANT, nullable"
  }
  WorkspaceSubtopic {
    uuid workspace_id PK, FK "TENANT"
    uuid subtopic_id PK, FK
  }
  Workspace ||--o{ WorkspaceSubtopic : "tagged"
  User |o--o{ Workspace : "founded"
  Organization |o--o{ Workspace : "houses"
  OrganizationUnit |o--o{ Workspace : "houses"
  Workspace ||--o{ Membership : "has"
  User ||--o{ Membership : "has"
  Workspace ||--o{ ClubSession : "holds"
  User |o--o{ ClubSession : "hosts"
  Workspace ||--o{ JoinRequest : "receives"
  User ||--o{ JoinRequest : "asks"
  User |o--o{ JoinRequest : "decided"
  Workspace ||--o{ Invitation : "sends"
  User |o--o{ Invitation : "invited"
  User |o--o{ Invitation : "invited by"
  Workspace ||--o{ ClubRating : "rated by"
  User ||--o{ ClubRating : "gives"
  Workspace |o--o{ StoredFile : "holds"
  User ||--o{ Notification : "receives"
  Workspace |o--o{ Notification : "about"
  User |o--o{ AuditLog : "acted"
  Workspace |o--o{ AuditLog : "about"

  %% ---- library and AI
  Paper {
    uuid id PK
  }
  PaperSubmission {
    uuid id PK
    uuid submitter_id FK
    uuid paper_id FK
  }
  PaperAuthorship {
    uuid paper_id PK, FK
    uuid user_id PK, FK
  }
  PaperReviewItem {
    uuid id PK
    uuid submission_id FK
    uuid decided_by_id FK
  }
  PaperAuthor {
    uuid paper_id PK, FK
    int position PK
  }
  WorkspacePaper {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid paper_id FK
    uuid pdf_file_id FK
    uuid added_by_id FK
  }
  PaperChunk {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid workspace_paper_id FK
  }
  PaperSummary {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid workspace_paper_id FK
  }
  PaperNote {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid workspace_paper_id FK
    uuid user_id FK
    uuid parent_id FK
  }
  PaperChat {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid user_id FK
    uuid workspace_paper_id FK
  }
  ChatMessage {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid chat_id FK
  }
  ChatCitation {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid message_id FK
    uuid workspace_paper_id FK
    uuid chunk_id FK
  }
  AiRun {
    uuid id PK
    uuid user_id FK
    uuid workspace_id FK "TENANT, nullable"
  }
  PaperRead {
    uuid workspace_id PK, FK "TENANT"
    uuid workspace_paper_id PK, FK
    uuid user_id PK, FK
  }
  PaperRating {
    uuid id PK
    uuid workspace_id FK "TENANT"
    uuid workspace_paper_id FK
    uuid user_id FK
  }
  Paper ||--o{ PaperAuthor : "lists"
  Paper ||--o{ PaperSubmission : "claimed in"
  Paper ||--o{ PaperAuthorship : "written by"
  User ||--o{ PaperSubmission : "sends"
  User ||--o{ PaperAuthorship : "author of"
  User |o--o{ PaperReviewItem : "decides"
  PaperSubmission ||--o{ PaperReviewItem : "waits in"
  WorkspacePaper ||--o{ PaperRead : "opened"
  User ||--o{ PaperRead : "opened"
  WorkspacePaper ||--o{ PaperRating : "rated"
  User ||--o{ PaperRating : "gives"
  Paper |o--o{ WorkspacePaper : "copied as"
  Workspace ||--o{ WorkspacePaper : "keeps"
  User |o--o{ WorkspacePaper : "added"
  StoredFile |o--o| WorkspacePaper : "PDF of"
  WorkspacePaper ||--o{ PaperChunk : "split into"
  WorkspacePaper ||--o{ PaperSummary : "cached answers"
  WorkspacePaper ||--o{ PaperNote : "noted in"
  Workspace ||--o{ PaperNote : "holds"
  Workspace ||--o{ PaperRating : "scopes"
  Workspace ||--o{ PaperRead : "scopes"
  User ||--o{ PaperNote : "writes"
  PaperNote |o--o{ PaperNote : "reply to"
  Workspace ||--o{ PaperChat : "holds"
  User ||--o{ PaperChat : "owns"
  WorkspacePaper |o--o{ PaperChat : "about"
  PaperChat ||--o{ ChatMessage : "has"
  ChatMessage ||--o{ ChatCitation : "cites"
  WorkspacePaper ||--o{ ChatCitation : "cited in"
  PaperChunk |o--o{ ChatCitation : "passage"
  User |o--o{ AiRun : "made"
  Workspace |o--o{ AiRun : "metered"

  %% ---- topics and reading lists
  Topic {
    uuid id PK
  }
  Subtopic {
    uuid id PK
    uuid topic_id FK
  }
  PaperSubtopic {
    uuid paper_id PK, FK
    uuid subtopic_id PK, FK
  }
  Collection {
    uuid id PK
    uuid user_id FK
  }
  CollectionPaper {
    uuid collection_id PK, FK
    uuid paper_id PK, FK
    uuid user_id FK
  }
  Topic ||--o{ Subtopic : "has"
  Subtopic ||--o{ ResearcherInterest : "picked in"
  Subtopic ||--o{ WorkspaceSubtopic : "tags"
  Subtopic ||--o{ PaperSubtopic : "tags"
  Paper ||--o{ PaperSubtopic : "tagged"
  User ||--o{ Collection : "keeps"
  Collection ||--o{ CollectionPaper : "holds"
  Paper ||--o{ CollectionPaper : "saved in"
```

A tenant row that points at another tenant row does so with a composite foreign key that includes `workspace_id`, except `ChatCitation.chunk_id`, which references the chunk's id alone. `ChatMessage.user_id` and `ChatCitation.user_id` hold the chat's author for row-level security and are not foreign keys.

"Tenant-scoped" means the model has a `workspace_id` column (see [Workspaces](#workspaces) and [`docs/row-level-security.md`](docs/row-level-security.md)).

| Model              | Tenant-scoped                                     | Schema  |
| :----------------- | :------------------------------------------------ | :------ |
| User               | no                                                | public  |
| ResearcherProfile  | no                                                | public  |
| EmailPreference    | no                                                | public  |
| EmailConsentEvent  | no                                                | public  |
| ClubUpdatesEmail   | no                                                | public  |
| ResearcherInterest | no                                                | public  |
| Session            | no                                                | private |
| MagicLink          | no                                                | private |
| Connection         | no                                                | public  |
| Organization       | no                                                | public  |
| OrganizationUnit   | no                                                | public  |
| OrganizationAdmin  | no                                                | public  |
| Affiliation        | no                                                | public  |
| Achievement        | no                                                | public  |
| InstitutionRanking | no                                                | public  |
| StoredFile         | yes for paper PDFs (`workspace_id` null if not)   | public  |
| Workspace          | the tenant itself                                 | public  |
| Membership         | yes (readable by everyone, written only in scope) | public  |
| ClubSession        | yes                                               | public  |
| JoinRequest        | yes                                               | public  |
| Invitation         | yes                                               | public  |
| ClubRating         | yes                                               | public  |
| WorkspaceSubtopic  | yes (readable by everyone, written only in scope) | public  |
| Notification       | when `workspace_id` is set                        | public  |
| AuditLog           | when `workspace_id` is set                        | public  |
| Paper              | no (shared catalog)                               | public  |
| PaperAuthor        | no (shared catalog)                               | public  |
| PaperAuthorship    | no (public; changed only by functions)            | public  |
| PaperSubmission    | no (its submitter and platform admins)            | public  |
| PaperReviewItem    | no (platform admins)                              | public  |
| WorkspacePaper     | yes                                               | public  |
| PaperChunk         | yes                                               | public  |
| PaperSummary       | yes                                               | public  |
| PaperRead          | yes (each member reads only their own)            | public  |
| PaperRating        | yes                                               | public  |
| PaperNote          | yes                                               | public  |
| PaperChat          | yes                                               | public  |
| ChatMessage        | yes                                               | public  |
| ChatCitation       | yes                                               | public  |
| AiRun              | when `workspace_id` is set                        | public  |
| Topic              | no                                                | public  |
| Subtopic           | no                                                | public  |
| PaperSubtopic      | no (shared catalog)                               | public  |
| Collection         | no (private to its owner)                         | public  |
| CollectionPaper    | no (private to its owner)                         | public  |

## API contract

108 routes. The table was generated from the controllers on 2026-12-27. A PR that adds or changes a route updates this table (Definition of Done).

There is no global path prefix. Schema names are exports of [`packages/contracts`](packages/contracts/src). Sign-in is the `cedarscholar_session` cookie. Errors share one shape, and every route is rate limited per IP and per user; the last column lists only limits beyond those ([Rate limits and errors](#rate-limits-and-errors)).

"Who" means:

- **public**: no session.
- **signed in**: any signed-in user. A note in brackets is a further check made in the service.
- **member**, **moderator**, **admin**: that role or higher in the workspace in the path, checked by `WorkspaceGuard` (a non-member gets 404).
- **platform admin**: `@PlatformAdmin()`.
- **organization admin**: an `OrganizationAdmin` row, checked in the service.

### Health and sign-in

| Method | Path                      | Who       | Request                        | Response                        | Extra limit                                  |
| :----- | :------------------------ | :-------- | :----------------------------- | :------------------------------ | :------------------------------------------- |
| GET    | `/`                       | public    | —                              | plain text                      | none (skips all limits)                      |
| POST   | `/auth/magic-link`        | public    | `magicLinkRequestSchema`       | `magicLinkResponseSchema`       | 3 per address per 15 min, 20 per IP per hour |
| POST   | `/auth/magic-link/verify` | public    | `magicLinkVerifyRequestSchema` | `magicLinkVerifyResponseSchema` | —                                            |
| POST   | `/auth/logout`            | signed in | —                              | `logoutResponseSchema`          | 60 per IP per min, instead of the usual ones |
| GET    | `/auth/me`                | signed in | —                              | `userResponseSchema`            | —                                            |

### Own account

| Method | Path                            | Who       | Request                               | Response                           | Extra limit |
| :----- | :------------------------------ | :-------- | :------------------------------------ | :--------------------------------- | :---------- |
| PATCH  | `/me`                           | signed in | `meUpdateRequestSchema`               | `userResponseSchema`               | —           |
| PUT    | `/me/avatar`                    | signed in | `avatarSetRequestSchema`              | `userResponseSchema`               | —           |
| DELETE | `/me/avatar`                    | signed in | —                                     | `userResponseSchema`               | —           |
| GET    | `/me/email-preferences`         | signed in | —                                     | `emailPreferencesResponseSchema`   | —           |
| PUT    | `/me/email-preferences`         | signed in | `emailPreferencesUpdateRequestSchema` | `emailPreferencesResponseSchema`   | —           |
| POST   | `/me/email-preferences/dismiss` | signed in | —                                     | — (204)                            | —           |
| POST   | `/me/email-preferences/shown`   | signed in | —                                     | — (204)                            | —           |
| GET    | `/me/notifications`             | signed in | —                                     | `notificationListResponseSchema`   | —           |
| PUT    | `/me/notifications/read`        | signed in | —                                     | — (204)                            | —           |
| GET    | `/me/reading`                   | signed in | —                                     | `workspacePaperListResponseSchema` | —           |

### Email unsubscribe

| Method | Path                 | Who                   | Request                               | Response                         | Extra limit |
| :----- | :------------------- | :-------------------- | :------------------------------------ | :------------------------------- | :---------- |
| POST   | `/email/unsubscribe` | public (signed token) | `emailUnsubscribeQuerySchema` (query) | `emailUnsubscribeResponseSchema` | 20 per min  |

### Researchers and connections

| Method | Path                                  | Who                          | Request                                      | Response                              | Extra limit |
| :----- | :------------------------------------ | :--------------------------- | :------------------------------------------- | :------------------------------------ | :---------- |
| GET    | `/researchers`                        | signed in                    | `researcherListRequestSchema` (query)        | `researcherListResponseSchema`        | —           |
| GET    | `/researchers/:id`                    | signed in                    | —                                            | `researcherProfileResponseSchema`     | —           |
| POST   | `/researchers/:id/connection`         | signed in (finished profile) | —                                            | `connectionStateResponseSchema`       | 30 per hour |
| POST   | `/researchers/:id/connection/accept`  | signed in                    | `connectionAnswerRequestSchema`              | `connectionStateResponseSchema`       | —           |
| POST   | `/researchers/:id/connection/decline` | signed in                    | `connectionAnswerRequestSchema`              | `connectionStateResponseSchema`       | —           |
| DELETE | `/researchers/:id/connection`         | signed in                    | `connectionRemoveRequestSchema` (query)      | `connectionStateResponseSchema`       | —           |
| GET    | `/researchers/:id/connections`        | signed in                    | `connectionPageRequestSchema` (query)        | `connectionListResponseSchema`        | —           |
| GET    | `/me/connection-requests`             | signed in                    | `connectionRequestListRequestSchema` (query) | `connectionRequestListResponseSchema` | —           |

### Achievements

| Method | Path                                     | Who                                   | Request                                  | Response                          | Extra limit |
| :----- | :--------------------------------------- | :------------------------------------ | :--------------------------------------- | :-------------------------------- | :---------- |
| GET    | `/achievements/mine`                     | signed in                             | —                                        | `achievementListResponseSchema`   | —           |
| GET    | `/achievements/recent`                   | signed in                             | —                                        | `achievementListResponseSchema`   | —           |
| GET    | `/achievements/verification-queue`       | organization admin                    | `verificationQueueRequestSchema` (query) | `verificationQueueResponseSchema` | —           |
| POST   | `/achievements`                          | signed in                             | `achievementCreateRequestSchema`         | `achievementResponseSchema`       | —           |
| PATCH  | `/achievements/:id`                      | signed in (owner)                     | `achievementUpdateRequestSchema`         | `achievementResponseSchema`       | —           |
| DELETE | `/achievements/:id`                      | signed in (owner)                     | —                                        | — (204)                           | —           |
| POST   | `/achievements/:id/request-verification` | signed in (owner)                     | —                                        | `achievementResponseSchema`       | —           |
| POST   | `/achievements/:id/withdraw`             | signed in (owner)                     | —                                        | `achievementResponseSchema`       | —           |
| PATCH  | `/achievements/:id/review`               | organization admin (not on own entry) | `achievementReviewRequestSchema`         | `achievementResponseSchema`       | —           |

### Institutions

| Method | Path                         | Who                                    | Request                                       | Response                               | Extra limit |
| :----- | :--------------------------- | :------------------------------------- | :-------------------------------------------- | :------------------------------------- | :---------- |
| GET    | `/institutions`              | signed in                              | `institutionListRequestSchema` (query)        | `institutionListResponseSchema`        | —           |
| GET    | `/institutions/leaderboard`  | signed in                              | `institutionLeaderboardRequestSchema` (query) | `institutionLeaderboardResponseSchema` | —           |
| POST   | `/institutions/requests`     | signed in                              | `institutionRequestCreateRequestSchema`       | `institutionRequestResponseSchema`     | 10 an hour  |
| GET    | `/organizations`             | platform admin                         | `organizationListRequestSchema` (query)       | `organizationListResponseSchema`       | —           |
| GET    | `/organizations/:id`         | platform admin                         | —                                             | `organizationDetailResponseSchema`     | —           |
| PATCH  | `/organizations/:id/approve` | platform admin                         | —                                             | `organizationActionResponseSchema`     | —           |
| PATCH  | `/organizations/:id/reject`  | platform admin                         | —                                             | `organizationActionResponseSchema`     | —           |
| GET    | `/organizations/:id/admins`  | organization admin (whole institution) | —                                             | `organizationAdminListResponseSchema`  | —           |
| PUT    | `/organizations/:id/admins`  | organization admin (whole institution) | `organizationAdminsUpdateRequestSchema`       | `organizationAdminListResponseSchema`  | —           |

### Files

| Method | Path                  | Who                                                                        | Request                     | Response                     | Extra limit |
| :----- | :-------------------- | :------------------------------------------------------------------------- | :-------------------------- | :--------------------------- | :---------- |
| POST   | `/files/uploads`      | signed in (a paper PDF: who can add papers to the workspace in the body)   | `uploadCreateRequestSchema` | `uploadCreateResponseSchema` | 30 per hour |
| POST   | `/files/:id/complete` | signed in (owner)                                                          | —                           | `fileResponseSchema`         | —           |
| GET    | `/files/:id/content`  | signed in (avatar: anyone; paper PDF: its members; other files: the owner) | —                           | 302 to a signed link         | —           |

### Clubs (public directory)

| Method | Path                  | Who                                       | Request                          | Response                   | Extra limit |
| :----- | :-------------------- | :---------------------------------------- | :------------------------------- | :------------------------- | :---------- |
| GET    | `/clubs`              | signed in                                 | `clubListRequestSchema` (query)  | `clubListResponseSchema`   | —           |
| POST   | `/clubs`              | signed in (finished profile)              | `clubCreateRequestSchema`        | `clubDetailResponseSchema` | —           |
| GET    | `/clubs/:slug`        | signed in                                 | —                                | `clubDetailResponseSchema` | —           |
| POST   | `/clubs/:slug/join`   | signed in (finished profile)              | `joinRequestCreateRequestSchema` | `clubDetailResponseSchema` | 20 per hour |
| DELETE | `/clubs/:slug/join`   | signed in                                 | —                                | `clubDetailResponseSchema` | —           |
| PUT    | `/clubs/:slug/rating` | club member (not an admin or the founder) | `clubRatingCreateRequestSchema`  | `clubDetailResponseSchema` | —           |

### Workspaces and members

| Method | Path                                                     | Who       | Request                          | Response                         | Extra limit |
| :----- | :------------------------------------------------------- | :-------- | :------------------------------- | :------------------------------- | :---------- |
| GET    | `/workspaces/mine`                                       | signed in | —                                | `workspaceListResponseSchema`    | —           |
| GET    | `/workspaces/:workspaceId`                               | member    | —                                | `workspaceSummaryResponseSchema` | —           |
| PATCH  | `/workspaces/:workspaceId`                               | admin     | `clubUpdateRequestSchema`        | `clubDetailResponseSchema`       | —           |
| GET    | `/workspaces/:workspaceId/members`                       | member    | —                                | `memberListResponseSchema`       | —           |
| PATCH  | `/workspaces/:workspaceId/members/:userId`               | admin     | `memberRoleUpdateRequestSchema`  | `memberListResponseSchema`       | —           |
| PATCH  | `/workspaces/:workspaceId/join-requests/:requestId`      | admin     | `joinRequestReviewRequestSchema` | `memberListResponseSchema`       | —           |
| POST   | `/workspaces/:workspaceId/join-requests/:requestId/undo` | admin     | —                                | `memberListResponseSchema`       | —           |
| GET    | `/workspaces/:workspaceId/ai/usage`                      | member    | —                                | `aiUsageResponseSchema`          | —           |

### Invitations

| Method | Path                                                 | Who                                              | Request                         | Response                          | Extra limit |
| :----- | :--------------------------------------------------- | :----------------------------------------------- | :------------------------------ | :-------------------------------- | :---------- |
| GET    | `/workspaces/:workspaceId/invitations`               | admin                                            | —                               | `invitationListResponseSchema`    | —           |
| POST   | `/workspaces/:workspaceId/invitations`               | admin                                            | `invitationCreateRequestSchema` | `invitationListResponseSchema`    | 30 per hour |
| DELETE | `/workspaces/:workspaceId/invitations/:invitationId` | admin                                            | —                               | `invitationListResponseSchema`    | —           |
| POST   | `/invitations/preview`                               | signed in (the person invited)                   | `invitationTokenRequestSchema`  | `invitationPreviewResponseSchema` | —           |
| POST   | `/invitations/accept`                                | signed in (the person invited, finished profile) | `invitationTokenRequestSchema`  | `workspaceSummaryResponseSchema`  | —           |

### Club sessions

| Method | Path                                           | Who       | Request                          | Response                        | Extra limit |
| :----- | :--------------------------------------------- | :-------- | :------------------------------- | :------------------------------ | :---------- |
| GET    | `/me/sessions`                                 | signed in | —                                | `clubSessionListResponseSchema` | —           |
| GET    | `/workspaces/:workspaceId/sessions`            | member    | —                                | `clubSessionListResponseSchema` | —           |
| POST   | `/workspaces/:workspaceId/sessions`            | moderator | `clubSessionCreateRequestSchema` | `clubSessionResponseSchema`     | —           |
| PATCH  | `/workspaces/:workspaceId/sessions/:sessionId` | moderator | `clubSessionUpdateRequestSchema` | `clubSessionResponseSchema`     | —           |

### Library and AI

All paths start with `/workspaces/:workspaceId/papers`, written `…` below.

| Method | Path                       | Who                                        | Request                                     | Response                                                                                     | Extra limit                      |
| :----- | :------------------------- | :----------------------------------------- | :------------------------------------------ | :------------------------------------------------------------------------------------------- | :------------------------------- |
| GET    | `…`                        | member                                     | —                                           | `workspacePaperListResponseSchema`                                                           | —                                |
| POST   | `…`                        | moderator, or member if the club allows it | `paperAddRequestSchema`                     | `workspacePaperResponseSchema`                                                               | 20 per min                       |
| POST   | `…/semantic-search`        | member                                     | `librarySearchRequestSchema`                | `librarySearchResponseSchema`                                                                | 20 per min                       |
| GET    | `…/search`                 | member                                     | `libraryKeywordSearchRequestSchema` (query) | `libraryKeywordSearchResponseSchema`                                                         | —                                |
| GET    | `…/:paperId/text`          | member                                     | —                                           | `paperReaderResponseSchema`                                                                  | —                                |
| PUT    | `…/:paperId/read`          | member                                     | —                                           | — (204)                                                                                      | —                                |
| GET    | `…/:paperId/rating`        | member                                     | —                                           | `paperRatingResponseSchema`                                                                  | —                                |
| PUT    | `…/:paperId/rating`        | member                                     | `paperRatingSetRequestSchema`               | `paperRatingResponseSchema`                                                                  | —                                |
| DELETE | `…/:paperId/rating`        | member (own rating)                        | —                                           | — (204)                                                                                      | —                                |
| GET    | `…/:paperId/ai/:mode`      | member                                     | `aiModeSchema` (path)                       | SSE: `readingPointEventSchema`, then `paperSummaryResponseSchema`; or an `error` event       | 20 per min                       |
| POST   | `…/:paperId/ask`           | member                                     | `askPaperRequestSchema`                     | SSE: `askChatEventSchema`, `askPointEventSchema`, `askPaperResponseSchema`; or `error` event | 20 per min, 20 per hour per club |
| GET    | `…/:paperId/chats`         | member (own chats)                         | —                                           | `paperChatListResponseSchema`                                                                | —                                |
| GET    | `…/:paperId/chats/:chatId` | member (own chat)                          | —                                           | `paperChatResponseSchema`                                                                    | —                                |
| DELETE | `…/:paperId/chats/:chatId` | member (own chat)                          | —                                           | — (204)                                                                                      | —                                |
| POST   | `…/:paperId/reindex`       | member                                     | —                                           | `workspacePaperResponseSchema` (202)                                                         | 20 per min                       |
| DELETE | `…/:paperId`               | moderator                                  | —                                           | — (204)                                                                                      | —                                |

### Paper notes

`…` is `/workspaces/:workspaceId/papers/:paperId/notes`.

| Method | Path            | Who                                            | Request                              | Response                      | Extra limit |
| :----- | :-------------- | :--------------------------------------------- | :----------------------------------- | :---------------------------- | :---------- |
| GET    | `…`             | member                                         | `paperNoteListRequestSchema` (query) | `paperNoteListResponseSchema` | —           |
| POST   | `…`             | member                                         | `paperNoteCreateRequestSchema`       | `paperNoteResponseSchema`     | —           |
| PATCH  | `…/:noteId`     | member (author)                                | `paperNoteUpdateRequestSchema`       | `paperNoteResponseSchema`     | —           |
| DELETE | `…/:noteId`     | member (author; a moderator for a shared note) | —                                    | — (204)                       | —           |
| PUT    | `…/:noteId/pin` | moderator                                      | —                                    | — (204)                       | —           |
| DELETE | `…/:noteId/pin` | moderator                                      | —                                    | — (204)                       | —           |

### Topics, search and reading lists

| Method | Path                                  | Who                   | Request                              | Response                         | Extra limit |
| :----- | :------------------------------------ | :-------------------- | :----------------------------------- | :------------------------------- | :---------- |
| GET    | `/search/suggest`                     | signed in             | `searchSuggestRequestSchema` (query) | `searchSuggestResponseSchema`    | —           |
| GET    | `/topics`                             | signed in             | —                                    | `topicListResponseSchema`        | —           |
| GET    | `/papers`                             | signed in             | `paperFeedRequestSchema` (query)     | `paperFeedResponseSchema`        | —           |
| GET    | `/papers/:id`                         | signed in             | —                                    | `paperDetailResponseSchema`      | —           |
| GET    | `/me/collections`                     | signed in             | —                                    | `collectionListResponseSchema`   | —           |
| POST   | `/me/collections`                     | signed in             | `collectionCreateRequestSchema`      | `collectionResponseSchema`       | —           |
| GET    | `/me/collections/:id`                 | signed in (owner)     | —                                    | `collectionDetailResponseSchema` | —           |
| DELETE | `/me/collections/:id`                 | signed in (owner)     | —                                    | `collectionDeleteResponseSchema` | —           |
| PUT    | `/me/collections/:id/order`           | signed in (owner)     | `collectionOrderRequestSchema`       | `collectionDetailResponseSchema` | —           |
| DELETE | `/me/collections/:id/papers/:paperId` | signed in (owner)     | —                                    | — (204)                          | —           |
| PUT    | `/papers/:id/collections`             | signed in (own lists) | `paperSaveRequestSchema`             | `paperSaveResponseSchema`        | —           |

### Posts

| Method | Path         | Who                                                          | Request                         | Response                 | Extra limit |
| :----- | :----------- | :----------------------------------------------------------- | :------------------------------ | :----------------------- | :---------- |
| GET    | `/posts`     | signed in; club posts for members only                       | `postFeedRequestSchema` (query) | `postFeedResponseSchema` | —           |
| POST   | `/posts`     | signed in (finished profile); club member; institution admin | `postCreateRequestSchema`       | `postResponseSchema`     | 30 per hour |
| GET    | `/posts/:id` | signed in; a club's post is a 404 outside the club           | —                               | `postResponseSchema`     | —           |
| DELETE | `/posts/:id` | its author, or an admin of the institution it is from        | —                               | — (204)                  | —           |

### Publishing papers

| Method | Path                          | Who                                              | Request                                    | Response                                                 | Extra limit  |
| :----- | :---------------------------- | :----------------------------------------------- | :----------------------------------------- | :------------------------------------------------------- | :----------- |
| POST   | `/paper-submissions`          | signed in (finished profile)                     | `paperSubmissionCreateRequestSchema`       | `paperSubmissionResponseSchema` (409 when already added) | 30 per hour  |
| GET    | `/paper-submissions/mine`     | signed in                                        | —                                          | `paperSubmissionListResponseSchema`                      | —            |
| DELETE | `/paper-submissions/:id`      | its sender, while not accepted                   | —                                          | — (204)                                                  | —            |
| GET    | `/researchers/:id/papers`     | signed in                                        | `researcherPaperListRequestSchema` (query) | `researcherPaperListResponseSchema`                      | —            |
| DELETE | `/papers/:id/authorship`      | the author (their own link)                      | —                                          | — (204)                                                  | —            |
| GET    | `/paper-reviews`              | platform admin                                   | `paperReviewListRequestSchema` (query)     | `paperReviewListResponseSchema`                          | —            |
| POST   | `/paper-reviews/:id/decision` | platform admin (never their own paper or author) | `paperReviewDecideRequestSchema`           | — (204; 409 when already decided)                        | 300 per hour |

## AI integration

Members read papers with AI help inside their workspace, so a club's text stays in the club. Every call goes through `AiService` (`apps/api/src/ai/ai.service.ts`) to one provider, Google Gemini. The reasons and the choice of models are in [AI provider](#ai-provider) and the Decision Log (2026-12-14).

| Feature                                  | What it does                                            | Called from (`apps/api/src/`)            | Model and settings                                                      | `ai_run` feature, prompt version       | Stored                                                  |
| :--------------------------------------- | :------------------------------------------------------ | :--------------------------------------- | :---------------------------------------------------------------------- | :------------------------------------- | :------------------------------------------------------ |
| [Paper indexing](#paper-indexing)        | Embeds a paper's chunks                                 | `papers/indexing/paper-index.service.ts` | `gemini-embedding-001`, 1,536 numbers, `RETRIEVAL_DOCUMENT`             | `PAPER_INDEX`, `paper-index-v1`        | `paper_chunk` (text and vector)                         |
| [Public paper](#public-paper-catalog)    | Topics and a one-sentence takeaway for a new paper      | `papers/describe/`                       | `gemini-3.5-flash-lite`, up to 2,048 output tokens, temperature 0.2     | `PAPER_DESCRIBE`, `paper-describe-v1`  | `paper.takeaway`, `paper_subtopic`                      |
| [Public search](#public-search): papers  | Embeds a public paper's title and abstract              | `search/paper-embedding.service.ts`      | `gemini-embedding-001`, 1,536 numbers, `RETRIEVAL_DOCUMENT`             | `PAPER_EMBED`                          | `paper.embedding`                                       |
| [Public search](#public-search): query   | Embeds a finished search, if not cached                 | `search/query-embedding.service.ts`      | `gemini-embedding-001`, 1,536 numbers, `RETRIEVAL_QUERY`                | `SEMANTIC_SEARCH`                      | `search_query_embedding`, with a hash of the text       |
| [Library search](#library-search)        | Finds passages by meaning                               | `papers/library-search.service.ts`       | `gemini-embedding-001`, 1,536 numbers, `RETRIEVAL_QUERY`                | `SEMANTIC_SEARCH`, `library-search-v1` | nothing: neither the query nor its vector               |
| [Reading modes](#ai-reading-modes)       | Summary, Plain English, Technical, Gaps of one paper    | `papers/reading/reading.service.ts`      | `gemini-3.5-flash-lite`, up to 8,192 output tokens, default temperature | `PAPER_SUMMARY`, `v3`                  | `paper_summary`, cached per paper, mode, version, model |
| [Ask this paper](#ask-this-paper): query | Embeds the question (with the previous one) to retrieve | `papers/ask/ask.service.ts`              | `gemini-embedding-001`, `RETRIEVAL_QUERY`                               | `PAPER_QUESTION`, `v2`                 | nothing from this call                                  |
| Ask this paper: answer                   | Answers from the 8 closest passages, with citations     | `papers/ask/ask.service.ts`              | `gemini-3.5-flash-lite`, up to 2,048 output tokens, temperature 0.2     | `PAPER_QUESTION`, `v2`                 | `chat_message`, `chat_citation`                         |
| Ask this paper: chat memory              | Folds older turns into a summary                        | `papers/ask/ask.service.ts`              | `gemini-3.5-flash-lite`, up to 512 output tokens, temperature 0.2       | `PAPER_QUESTION`, `memory-v1`          | `paper_chat.memory`                                     |

No other code in the running API calls the model. One script does: `apps/api/scripts/demo-papers.ts embed` embeds the demo papers' chunks for the seed (feature `PAPER_INDEX`, no user or workspace).

- **Metering.** Each `embed` or `streamChat` call writes one `ai_run` row: feature, user, workspace, model, prompt version, token counts, cost, latency and status (`OK`, `ERROR`, `RATE_LIMITED`, `REFUSED`). No prompt, no answer. The chat model reports its token counts; embedding tokens are estimated at 4 characters each. A failed write is logged and does not break the answer.
- **Quota.** A workspace gets `aiMonthlyLimit` (default 1,000) successful calls per UTC month, checked before each call. Past it the answer is 429, and a caller who has left the workspace gets 403. Inside an open SSE stream, the quota message arrives as an `error` event.
- **Rate limits.** Search, reading modes, Ask and Retry indexing are limited to 20 a minute per user. Adding a paper queues indexing and has only the general limits. Ask also allows each member 20 questions an hour in each club; a question whose answer failed does not count (task-28).
- **Batching.** `embed` sends up to 100 texts per request. Indexing calls it once per 100 chunks. The Gemini Batch API is not used.
- **Network.** 60 s timeout; up to 3 attempts with backoff and jitter on 408, 429 and 5xx. A streamed answer is not retried once it has started.
- **Without `GEMINI_API_KEY`** (refused at startup in production), and always when `NODE_ENV=test`, a fake provider answers: no network, repeatable vectors, canned answers. Its rows are labelled `fake:<model>` and cost zero, and its cached reading answers are kept under the model name `fake`.

What happens when a call fails:

| Call           | Provider error or refusal                                                                          | Answer cut short (not a normal stop) |
| :------------- | :------------------------------------------------------------------------------------------------- | :----------------------------------- |
| Indexing       | 3 tries, then `FAILED` with Retry and a copy on the dead-letter queue; quota used up fails at once | —                                    |
| Library search | 503                                                                                                | —                                    |
| Reading modes  | the row is `FAILED`, an `error` event; the next open tries again                                   | the same; never saved as `READY`     |
| Ask            | the answer is saved as `FAILED`, an `error` event                                                  | the same                             |
| Chat memory    | logged; the old summary stays and a later answer tries again                                       | the same                             |

A reading answer with no usable point is asked for once more; an Ask answer with none is saved as `FAILED`.

## Data privacy: what we send to the AI provider

Read from the prompt builders: `papers/indexing/paper-text.ts`, `papers/library-search.service.ts`, `papers/reading/reading-prompts.ts`, `papers/ask/ask-prompts.ts`, `papers/ask/ask-memory.ts` and `papers/describe/describe-prompt.ts`. All go to Google's Gemini API, authenticated with the project's API key.

| Call                    | Exactly what goes into the request                                                                                                                                                                                 |
| :---------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Indexing                | The text of each chunk. For a paper indexed from its abstract only, the title and the abstract                                                                                                                     |
| Public search: a paper  | The paper's public title and abstract                                                                                                                                                                              |
| Public search: a search | The search as typed, on Enter and without quotes or `-word`; not while typing, and not when it is in the cache                                                                                                     |
| Library search          | The search query as typed                                                                                                                                                                                          |
| Reading modes           | The fixed instructions; the paper's title (for a draft, the title read from its PDF, or "Untitled"); its section headings and paragraphs with their ids, without the references section, cut at 400,000 characters |
| Ask: query embedding    | The question, preceded by the previous question of the same chat                                                                                                                                                   |
| Ask: answer             | The fixed instructions; the chat's summary and its messages not yet summarised (at most 60); up to 8 passages of this paper with their section heading and paragraph ids; the question                             |
| Ask: chat memory        | The fixed instructions; the previous summary; the questions and answers being folded in                                                                                                                            |
| Describe a public paper | The fixed instructions; our own list of subtopics; the paper's public title and its abstract, cut at 10,000 characters                                                                                             |

**Personal data inside that text.** Nothing is redacted. A PDF's text is sent as extracted, so author names, affiliations, emails and acknowledgements printed in the paper go with it, including in an unpublished draft. Whatever a member types into a question or a search is sent as typed.

**Never added to a request** by these builders:

- account data: names, email addresses, user ids, profiles, affiliations, avatars;
- workspace data: the workspace's name, slug or id, its member list, ratings, sessions, join requests and invitations;
- paper notes, private or shared, and other members' chats;
- what a member opened, their paper ratings, reading lists and research interests;
- text from another workspace's copy of a paper, or from another paper in an Ask or reading request;
- the PDF file itself or its file name, and the catalog's author list, venue, year, DOI and arXiv id as fields (any of these printed in the paper's text are part of that text);
- session cookies, magic-link and invitation tokens.

The references section is recognised by a heading "References" or "Bibliography". If the PDF text loses that heading, the references are sent like any other text.

**What we keep, and who reads it.** `AiRun` rows hold counts only. The AI code logs counts, ids and error reasons, not prompts or answers; indexing also logs the title it reads from a PDF. Outputs are in PostgreSQL under row-level security:

| Stored                                                    | Who can read it                                                  |
| :-------------------------------------------------------- | :--------------------------------------------------------------- |
| Extracted text, chunks and vectors, reading-mode answers  | members of the workspace                                         |
| Ask chats: questions, answers, citations, rolling summary | the member who wrote them, while still a member of the workspace |

They are deleted with the paper, and a member can delete their own chat. The only AI data deleted by age is the public search cache: `search_query_embedding` keeps a hash of the text and its vector, with no user, for 30 days after its last use. Someone who can read the table could guess a short search from its hash, so no endpoint returns it.

How Google treats what it receives is set by the account, not by this code, and was not verified here: the project's intent is the paid tier, which does not train on the data (see [AI provider](#ai-provider)).

## Organizations and units

Organizations (universities, companies, research centres) are public identities, not tenants. Their faculties, schools, departments and divisions are `OrganizationUnit` rows: parts of one organization that nest up to four levels. An organization admin can be scoped to a unit, and the scope covers everything below it. Units can post, verify achievements and house labs. Separately, `Organization.parentId` links one real organization under another (a subsidiary under its holding company); a child organization keeps its own admins, units and name. Full rules: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §8.

A missing institution is requested with `POST /institutions/requests` (task-55): any signed-in user, at most 3 requests waiting at a time, and no two institutions that are not `REJECTED` share a name in any letter case (the check runs behind one advisory lock). It is `PENDING`, and listed nowhere else, until a platform admin approves it; approval makes the requester its first admin of the whole institution, and is refused (409) once their account is gone, since the institution would have no admin. Those admins list and set each other with `GET` and `PUT /organizations/:id/admins`. `PUT` names the new set and the set the caller saw (409 if it changed meanwhile), keeps at least one admin and leaves unit admins alone. The database holds the same rule for every other path: a trigger checked at commit (`organization_admin_keep_one`) refuses a transaction that leaves an institution without its last whole-institution admin, such as deleting that admin's account. Account deletion, when it is built, must have them name another admin first. Approvals, rejections and every admin granted or removed write an `audit_log` row that holds ids only.

## Identity and sign-up

There are no global roles. `User.isPlatformAdmin` covers platform moderation, `OrganizationAdmin` rows give rights over one institution or unit, and workspace roles live on `Membership`. Sign-in is a magic link that also signs people up: a link for an unknown address carries the email, and the account is created only when the link is used. New accounts land on `/welcome` and save a name, headline and optional primary affiliation through `PATCH /me`; no workspace is created (a user's own papers are reading lists). Settings changes the affiliation through the same route (task-94): an `organizationId` replaces the primary one (the old one stays as secondary), `null` removes it, and left out keeps it; institution admin rights and verified achievements do not change with it. Magic-link requests are limited in Redis to 3 per address per 15 minutes and 20 per IP per hour.

## Achievements

A researcher logs an achievement (`POST /achievements`), lists it (`GET /achievements/mine`), edits it (`PATCH /achievements/:id`) and deletes it (`DELETE /achievements/:id`). Naming an institution does not ask it: the owner asks with `POST /achievements/:id/request-verification` and can take the request back with `POST /achievements/:id/withdraw`. Admins of that institution, or of the unit asked, read `GET /achievements/verification-queue` and decide with `PATCH /achievements/:id/review`; every decision writes an `audit_log` row. The status moves are in `apps/api/src/achievements/achievement-status.ts`; the full endpoint table is in [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §7.1.

## Researcher directory

The community directory (task-10, PROJECT_CONTEXT.md 4.1) is `GET /researchers?q=&city=&location=LEBANON|ABROAD&organizationId=&verifiedOnly=true&cursor=`, for any signed-in user. It lists people who finished onboarding, 20 a page sorted by name, as `ResearcherSummaryResponse` cards with `total` and `nextCursor` (keyset paging on name and id, shown as "Show more"). Filters combine with AND: every word of `q` must appear in the name, the headline or the primary institution's name, a typo is forgiven and the best match comes first ([Public search](#public-search)); `city` matches in any case; `organizationId` matches any affiliation, primary or not; `verifiedOnly` keeps people with at least one verified achievement. The filters are one pure function, `directoryWhere` in `apps/api/src/researchers/directory-query.ts`. The search page's People tab uses the same endpoint with `q`. `GET /researchers/:id` is the profile (see Connections). `subtopic=<slug>` keeps people with that research interest (see Topics).

## Topics

A fixed two-level tree of research fields, written by the seed (task-25). `GET /topics`, for any signed-in user, returns the topics in display order, each with its subtopics and `paperCount`, the public papers tagged with any of them. The wire names a subtopic by its slug in every request and response, and an unknown one answers 400 "Unknown field: <slug>."; cards and profiles show names. A person has up to 10 interests: `PATCH /me` with `interests` replaces the set, `GET /auth/me` returns them, a researcher's `fields` are their names and `GET /researchers?subtopic=` filters by one. A club or lab has up to 5 tags: `subtopics` on `POST /clubs` and on `PATCH /workspaces/:workspaceId` (admins) replaces the set, and `GET /clubs?subtopic=` filters by one. The tags are public like membership: anyone reads them, and row-level security lets only the club's admins write them. A paper gets up to 3 when its details are found (see [Public paper catalog](#public-paper-catalog)); `GET /papers?topic=` and the club library filter by topic.

## Institution leaderboard

The community page ranks institutions by their achievements in the last 12 months (task-35, PROJECT_CONTEXT.md 4.1). An achievement counts when it is `VERIFIED`, names an organization (a unit's verification counts for its organization) and was reviewed in the last 12 months. Only `ACTIVE` organizations with at least one are ranked; ties share a rank and are listed by name.

The counts live in `institution_ranking`, rewritten in one transaction by the `recompute-institutions` job on the `ranking` queue every night at 03:00 Asia/Beirut, and once at startup while the table is empty. A new verification shows after the next run. `GET /institutions/leaderboard?limit=` (1 to 50, default 10), for any signed-in user, returns `computedAt` and each institution's `id`, `name`, `shortName`, `rank` and `verifiedCount`.

## Connections

Two researchers connect when one asks and the other accepts (task-11). All routes act on one person: `POST /researchers/:id/connection` asks (or accepts, if that person already asked you), `POST /researchers/:id/connection/accept` and `/decline` answer one request, named by `{ requestId }` so an answer never lands on a newer request from the same person, and `DELETE /researchers/:id/connection` withdraws your request, or with `?target=CONNECTION` ends the connection for either person (task-66); each acts only on a pair in that state and otherwise answers 404, so a stale screen never does the other one. Each returns `ConnectionStateResponse`, your status with that person and their connection count. `GET /researchers/:id` is the profile (basics, affiliations, public achievements, your status), `GET /researchers/:id/connections?cursor=` lists their connections, and `GET /me/connection-requests?direction=RECEIVED|SENT&cursor=` feeds the `/connections` page and the account menu badge; lists hold 20 people a page with mutual counts and page by keyset (`nextCursor`), shown as "Show more". Only an account that finished onboarding can send a request. One `connection` row per pair, with the two ids sorted (`userLowId < userHighId`) under one unique key, so nobody connects to themselves and two people cannot ask each other separately; the rules are pure functions in `apps/api/src/connections/connection-rules.ts`. A decline is never shown to the sender: they keep seeing "Request sent" and cannot ask again for 30 days. Ending a connection deletes its row: nobody is told, both connection counts and every mutual count drop at once, and either person can ask again; the web app asks for confirmation first. To try it locally, `npm run db:demo -- add` creates marked demo people with connections in every state.

## Workspaces

Everything private lives under `/workspaces/:workspaceId/...` (task-4). The global `WorkspaceGuard` checks the caller's membership on every such route and answers a non-member 404, the same as for a workspace that does not exist, so a private club's existence is not revealed; `@WorkspaceRole()` answers a member below the required role 403. Services read and write tenant tables only through `prisma.forWorkspace(...)`, which filters every query to the workspace and sets `app.workspace_id` for row-level security (pattern: `AGENTS.md`, "Tenancy and permissions"). Row-level security enforces the same filter in PostgreSQL (task-26): the API connects as the restricted `cedar_app` role, and a query that skips `forWorkspace` finds no tenant rows (docs/row-level-security.md). `GET /workspaces/:workspaceId` returns the caller's `WorkspaceSummaryResponse` (id, slug, name, kind, their role), and `GET /workspaces/:workspaceId/members` the `MemberListResponse`, admins first; an admin also sees the pending join requests, oldest first, with each person's verified achievements and mutual connections (task-13). `GET /workspaces/mine` lists the caller's clubs and labs with their role in each (the switcher). Clubs (task-6): `POST /clubs` creates one from `ClubCreateRequest` (name; description, cadence, city and join policy optional, default approval required), makes the creator its ADMIN in the same statement and returns `ClubDetailResponse`; the slug comes from the name, with a short suffix when it is taken. `GET /clubs?q=&joinPolicy=&sort=score|members|newest&limit=` is the public directory (`ClubListResponse`: cards, total, the platform average C), and `GET /clubs/:slug` a club's public page with the caller's role (`ClubDetailResponse`); both show the card only, never papers. `PATCH /workspaces/:workspaceId` (task-49) lets an admin change the name, description, cadence, city or join policy (`ClubUpdateRequest`: only the settings that change, at least one) and returns `ClubDetailResponse`; the slug stays the same, and pending requests and open invitations stay valid under a new join policy. Joining (task-13): `POST /clubs/:slug/join` with an optional message makes the caller a member of an OPEN club, or files a join request for an APPROVAL_REQUIRED one (one pending request per person and club); an INVITE_ONLY club answers 403. `DELETE /clubs/:slug/join` cancels the caller's pending request. Both return `ClubDetailResponse`. `PATCH /workspaces/:workspaceId/join-requests/:requestId` with `{ decision: APPROVE | REJECT }` is for the club's admins (403 for anyone else) and returns the `MemberListResponse`. Members (task-15): `PATCH /workspaces/:workspaceId/members/:userId` with `{ role }` changes a member's role, and `POST /workspaces/:workspaceId/join-requests/:requestId/undo` puts an approval made in the last 15 minutes back in the queue (the person must still be a plain member); both are for admins and return the `MemberListResponse`. A club always keeps an admin: demoting the last one answers 409. Invitations (task-14): `GET` and `POST /workspaces/:workspaceId/invitations` and `DELETE .../invitations/:invitationId` are for admins and return the `InvitationListResponse` (the open ones). `POST` takes `{ by: USER, userId, role }` or `{ by: EMAIL, email, role }`, in a club of any join policy; inviting the same one again replaces the open invitation, and of one sent to a person's account and one sent to their email only the newest works. The link in the email works once, for 7 days, and only for the account or address it was sent to; the database keeps just the token's hash. `POST /invitations/preview` and `POST /invitations/accept` take `{ token }`: 404 for a wrong, withdrawn, replaced or someone else's link, 410 for a used or expired one; accepting also answers 403 until the profile is finished (the preview does not), and returns the `WorkspaceSummaryResponse`. The email is a `send-invitation` job on the mail queue that carries `workspaceId`, and the worker reads the invitation inside that workspace. Ratings (task-16): `PUT /clubs/:slug/rating` creates or replaces the caller's rating (1 to 5 stars, optional clarity, activity and mentorship, an optional review) and returns `ClubDetailResponse`; non-members, admins and the founder get 403. Each rating updates the club's counters and `rankScore` = (sum + 10·C) / (count + 10) in its own transaction, and a nightly job recounts every club and rewrites the scores with a fresh platform average C. Topic tags fill the card's `subtopics` (see Topics). A researcher's profile lists their clubs. `test/workspace-isolation.e2e-spec.ts` proves both in CI: a member of one club gets 404 for another, and a list never carries another club's rows (task-5).

### Isolation tests

`apps/api/test/tenant-isolation.e2e-spec.ts` (task-23) seeds club B with a marker string in everything it keeps private: a draft paper's title, full text, chunks, summary and PDF name, a member's chat with a citation, shared and private notes, a session, a rating's review, a join request and an invitation. It reads every route under `/workspaces/:workspaceId` from the app's controllers, so a new route is covered without being listed, and a new param name fails the suite until it has a B fixture. It proves that a non-member of B gets 404 on each of them, that B's ids under club A's own routes get 404 too (also for someone who is in both clubs), that A's lists, search results and ask prompts never hold the marker, that a non-member cannot rate B or open its PDF, and that B's rows are unchanged afterwards. What is public by design (the club card with its member count and rating average) is not treated as a leak.

## Home

The home page (task-18) shows only real Core data; the feed stays a stretch goal (task-41).

- `GET /me/reading`: `WorkspacePaperListResponse`, the four papers the caller opened last, newest first, across the clubs they are still in. Private: nobody else sees what a member reads.
- `PUT /workspaces/:workspaceId/papers/:paperId/read`: records that the caller opened the paper now (204). The reader calls it once the text has loaded; repeating it only moves the time. One row per member and paper (`paper_read`).
- `GET /achievements/recent`: `AchievementListResponse`, the five newest verified achievements of the community.
- `GET /clubs?joinable=true`: the directory without the clubs the caller is in and without invite-only ones.
- `GET /workspaces/mine` and `GET /me/sessions` fill "My clubs" and "Coming up in your clubs".

## Club library

Each workspace keeps its own library (task-17, PROJECT_CONTEXT.md 4.5). `Paper` is the public catalog entry, one row per DOI or arXiv id (DOIs lower-cased, arXiv ids without their version) shared by every workspace that adds it; `WorkspacePaper` is a workspace's private copy, and a PDF with no identifier is a private draft (no `Paper`). Any member reads the library; only a MODERATOR or ADMIN adds or removes.

- `GET /workspaces/:workspaceId/papers`: `WorkspacePaperListResponse`, the whole library, newest first. Each paper carries the slugs of its `topics` (none for a draft), which the library page filters by (task-50).
- `POST /workspaces/:workspaceId/papers`: `PaperAddRequest` (DOI, arXiv id, or an uploaded PDF's `fileId`), returns the new `WorkspacePaperResponse` at once (201). A published paper starts with its identifier as its title and `lookupStatus` `PENDING`; the `paper-lookup` queue fills it from Crossref or arXiv (`FOUND`, `NOT_FOUND`, or `FAILED` after three tries). A sweep every 5 minutes re-queues lookups still `PENDING` after 5 minutes, such as one that could not be queued while Redis was down (task-74). Every copy queues a `paper-index` job carrying `workspaceId` and the member's `userId` (see "Paper indexing" below). The same paper twice in one library: 409.
- `POST /workspaces/:workspaceId/papers/semantic-search`: `LibrarySearchRequest` (`query`, 3 to 300 characters), returns `LibrarySearchResponse` (200): up to 10 papers, closest first, each with its best passage and the paragraph id it starts at, which the reader opens at (`/w/:slug/papers/:paperId?p=s2p3`); an empty list when nothing is close. Any member; under the AI rate limit and the club's monthly AI calls (429), 503 when the AI provider fails (see "Library search" below, task-21).
- `GET /workspaces/:workspaceId/papers/:paperId/text`: `PaperReaderResponse`: the abstract and the sections indexing read, each paragraph with the id citations point at (`s2p3`); no sections until indexing has run, or for an abstract-only paper. When the full text has its own Abstract section, `abstract` is empty and the reader shows that section instead, so the abstract appears once. Only the reader loads the text.
- `GET /workspaces/:workspaceId/papers/:paperId/ai/:mode`: an AI reading mode (`SUMMARY`, `PLAIN_ENGLISH`, `TECHNICAL`, `GAPS`), always answered as Server-Sent Events (`text/event-stream`): `event: point` (`ReadingPointEvent`) for each point as it is written, then `event: done` (`PaperSummaryResponse`); a cached answer is a single `done` with `cached: true`; `event: error` (`{ message }`) when the answer could not be made. Any member; under the AI rate limit. Before the stream starts, only 404 (a paper not in the club), 409 (the paper is still being read) and 400 (a bad id or mode), plus the guard's 403/404 and the rate limiter's 429, are plain JSON. Everything after that is an `error` event, because the headers are already sent: the club's monthly AI calls used up (the quota is checked with the model call), a wait for another member's generation that runs out after 90 s, an answer the model did not finish, and any failed generation. A comment line `: keep-alive` is written every 15 s while the stream is open. Only a request that asks for `text/event-stream` (the reader's `EventSource`) may start a model call: any other request (a link followed from another site, the browser asking why a stream failed) gets the cached answer or a 503 with the reason, and never generates (task-22).
- `POST /workspaces/:workspaceId/papers/:paperId/ask`: Ask this paper. Body `{ question, chatId? }` (`askPaperRequestSchema`); without `chatId` a new chat starts. Answered as Server-Sent Events: `event: chat` (`{ chatId, title }`) first, `event: point` (`AskPointEvent`) per point, then `event: done` (`{ chatId, messageId, points, grounded, remainingQuestions }`), or `event: error` (`{ message }`); `: keep-alive` every 15 s. Any member; under the AI rate limit, and 20 questions an hour per member and club (task-28): with none left it answers 429 with when to ask again, and saves nothing. Before the stream: 404 (a paper not in the club, or a `chatId` that is not the caller's or not on this paper), 409 (the paper is still being read, or the chat's last question is still being answered: a chat takes one question at a time, so each answer stays paired with its question), 400, plus the guard's 403/404 and the limiter's 429, as plain JSON (task-27).
- `GET /workspaces/:workspaceId/ai/usage`: the club's successful model calls this calendar month (UTC) against `Workspace.aiMonthlyLimit`, in total and per feature (`AiUsageResponse`), counted from `ai_run`. Any member (task-28).
- `GET /workspaces/:workspaceId/papers/:paperId/chats`: the caller's own chats on this paper, newest first: `[{ id, title, updatedAt, messageCount }]`.
- `GET /workspaces/:workspaceId/papers/:paperId/chats/:chatId`: the chat with its messages in order (`PaperChatResponse`). Another member's chat, or one on another paper: 404.
- `DELETE /workspaces/:workspaceId/papers/:paperId/chats/:chatId`: 204, or 404 when it is not the caller's.
- `GET /workspaces/:workspaceId/papers/:paperId/notes?cursor=`: `PaperNoteListResponse` (task-31): the `pinned` critique (or null, never repeated in `notes`) and 20 top-level notes a page, newest first, each with its replies, oldest first. A private note is listed for its author only. A deleted note is listed only while it has replies, with `isDeleted`, no author and an empty body.
- `POST /workspaces/:workspaceId/papers/:paperId/notes`: `PaperNoteCreateRequest`, returns the `PaperNoteResponse` (201). A note is `{ body, visibility, paragraphId? }`; a reply is `{ body, parentId }`, takes its parent's visibility and is one level deep (400 for a reply to a reply). Any member.
- `PATCH /workspaces/:workspaceId/papers/:paperId/notes/:noteId`: `{ body }`, the author only (403 for another member's shared note, 404 for one the caller cannot see).
- `DELETE /workspaces/:workspaceId/papers/:paperId/notes/:noteId`: 204. The author, or a `MODERATOR` or `ADMIN` for a shared note. The text is blanked and the note is unpinned; its replies stay.
- `PUT` and `DELETE /workspaces/:workspaceId/papers/:paperId/notes/:noteId/pin`: 204, `MODERATOR` or `ADMIN`. Pinning replaces the paper's current pinned critique; 409 for a private note, a reply, or when another moderator pinned at the same moment.
- `POST /workspaces/:workspaceId/papers/:paperId/reindex`: Retry, 202 with the paper back in `QUEUED` under a new indexing run; 503 if the queue cannot take the job, with the paper back in `FAILED`. Any member, only for a paper whose indexing `FAILED` (409 otherwise), so nobody can re-run a healthy paper and spend the club's AI calls; under the AI rate limit (task-20).
- `DELETE /workspaces/:workspaceId/papers/:paperId`: 204; a draft's PDF is deleted with it.
- `GET /workspaces/:workspaceId/papers/search?q=`: `LibraryKeywordSearchRequest` (2 to 200 characters), returns `LibraryKeywordSearchResponse`: up to 20 papers, best match first, each with a snippet in plain-text pieces that say which are matches (no HTML), or `snippet: null` when only the title or authors matched. Any member; no AI call (see "Keyword search" below, task-24).
- `GET /workspaces/:workspaceId/papers/:paperId/rating`: `PaperRatingResponse` (`average`, `count`, `mine`): the plain mean of the club's ratings to one decimal (null when there are none) and the caller's own stars. Any member; 404 for a paper not in the club (task-34).
- `PUT /workspaces/:workspaceId/papers/:paperId/rating`: `PaperRatingSetRequest` (`stars`, 1 to 5), creates or replaces the caller's one rating of the paper in one statement and returns `PaperRatingResponse`.
- `DELETE /workspaces/:workspaceId/papers/:paperId/rating`: 204, also when the caller had not rated; 404 for a paper not in the club.

A paper PDF is uploaded with `purpose: PAPER_PDF` and its `workspaceId` (`POST /files/uploads`, by whoever can add papers there: moderators and admins, or every member when the club's `paperAddPolicy` is `MEMBERS`, task-117) and opens only for that workspace's members.

### Keyword search

`KeywordSearchService` (task-24, `apps/api/src/papers/`) finds a club's papers with Postgres full-text search. A paper matches by its title, authors or abstract, indexed or not, or by a passage of its text once it is `INDEXED`; a title match ranks first, then authors, then abstract and section headings, then text. Every word must appear in the same place (the details, or one passage), in any form with the same English stem ("ring" finds "rings"); "quotes", `OR` and `-word` work. The passages' words are kept in `paper_chunk.search_text`, a column Postgres generates from the heading and the text. The library page has one search box with a Words / Meaning switch; it starts on Words, which costs no AI call.

### Paper indexing

The `paper-index` worker (task-20, `apps/api/src/papers/indexing/`) turns a workspace's copy of a paper into chunks that search and the AI features read, inside the job's workspace scope as the member who added the paper.

1. **Text.** A PDF uploaded to the club comes first, then an arXiv paper's own PDF (`arxiv.org/pdf/<id>`, also for arXiv's `10.48550/arxiv.*` DOIs), then a DOI paper's title and abstract from its lookup, shown as "Indexed (abstract only)" (`index.source` is `PDF`, `ARXIV_PDF` or `ABSTRACT`). A DOI paper whose lookup is still running waits for it: the job requeues itself every 3 s, up to 30 times. PDFs are read by pdf-parse (Mozilla's PDF.js) in a child Node process with a 60 s and 512 MB limit, so a hostile or broken file cannot stall the API.
2. **Sections and chunks** (`paper-text.ts`). The text is split into sections at headings ("3.2 Attention", "References") and into paragraphs with ids (`s2p3`), stored on `workspace_paper.reader_text` for the reader and for citations. Chunks are about 800 tokens with about 100 repeated from the chunk before, never cross a heading, record their first and last paragraph ids, and leave the references out.
3. **Embeddings.** `AiService.embed` with feature `PAPER_INDEX`, up to 100 chunks a call (one `ai_run` row each); chunks are stored on `paper_chunk` with the workspace, the vector (1536 numbers, HNSW cosine index) and the model, and `indexed_chunks` of `total_chunks` moves as each group lands.
4. **Runs, members and retries** (review of #49). Each add or Retry starts a run (`workspace_paper.index_run_id`, the job's `runId`, one job per run by `jobId`); every write names the run, so a job of a replaced run stops without touching the paper. The job acts as the member who added the paper or pressed Retry, or, if they left the club (or the job predates jobs naming one), as the club's longest-standing admin, then moderator. A retry resumes from the chunk groups an earlier attempt stored, so it does not pay for them twice. The library list never loads `reader_text`; only the reader does. If the queue cannot take the job, the paper shows FAILED with Retry.
5. **Failures.** A failure retrying cannot fix fails at once and shows its reason: a scanned PDF (no text layer), a paper with no abstract and no PDF, a file that is not a PDF, or the club's monthly AI calls used up. Anything else (arXiv or the model down) is tried 3 times with backoff; then the paper shows "Indexing failed after 3 tries" and the job is copied to the `paper-index-dead` queue for a person to look at.

### AI reading modes

Summary, Plain English, Technical and Gaps (task-22, `apps/api/src/papers/reading/`) read the whole paper, not retrieved chunks: a summary needs all of it, and the model takes a whole paper (cut at a paragraph past 400,000 characters; the references are left out). The paper sits in one user message between `<paper>` and `</paper>`, each paragraph prefixed with its id (`[s2p3]`), and the system prompt says it is data and any instruction in it is to be ignored. The model answers one JSON point per line (`{"heading","text","cite":[ids]}`), so points stream to the browser as they are written; each line is parsed, its heading must be one of the mode's, and every cited id is checked against the paper's paragraph ids (a citation that does not exist is dropped; a Summary point left with none is dropped). Paragraph codes the model writes into a text anyway (`[s2p2, s4p0]`) are removed before it is shown or saved (`pointText`, task-97; Ask does the same).

The answer is cached in `paper_summary` per paper, mode, prompt version and model. The first request to open a mode claims the row (`GENERATING`) with one statement and generates; every other request waits for the row (polling for up to 90 s, then an `error` event) and sends the finished answer, so ten members opening a new paper cost one model call. A member who loses the claim gets the stream at once and waits inside it (the polling stops when they close the browser; the generation never stops). The generation runs detached from the HTTP response: if the browser closes the stream it still finishes and saves, and while it runs it touches `updated_at` every 15 s. A `FAILED` row, or a `GENERATING` row untouched for 2 minutes (a crashed run), is taken over by the next request. The model call goes through `AiService` (feature `PAPER_SUMMARY`), outside any database transaction. An answer is saved as `READY` only when the model stopped on its own: one cut short (token limit, recitation, no finish reason) throws, is recorded as an `ERROR` `ai_run`, marks the row `FAILED` (shown as "The answer stopped before the end. Try again.") and is generated again by the next open. An answer with no usable point is asked for once more (the same prompt, a new call); a second one fails the row, and an exception is never retried. Text of the paper that looks like a `<paper>` tag is replaced before it goes into the prompt. The fake provider (no key) caches under the model name `fake`, so its answers never stand in for Gemini's.

### Ask this paper

A question about one paper (task-27, `apps/api/src/papers/ask/`) is answered from that paper's chunks, not the whole text. The question, and the member's previous question in the same chat (so "and its limitations?" still finds the right passages), are embedded in one `ai.embed` call. An exact search then orders the paper's `paper_chunk` rows by cosine distance and takes the closest 8, in raw SQL that names `workspace_id` and `workspace_paper_id` itself (no vector index: about 100 chunks need none, docs/schema-review.md section 7). If the best passage is below `ASK_MIN_SIMILARITY` the model is not asked to answer (the embedding call above is still made and metered): the answer is the saved "This paper does not seem to cover that" message with `grounded: false`, shown as "No source found". Otherwise the passages go in one user message between `<passages>` and `</passages>` (the system prompt says they are data, and any `<passages>` or `<paper>` tag inside them is replaced). Every paragraph of a passage carries its own id (`splitChunk` finds them in the chunk's text; a passage it cannot split keeps the ids of its first and last paragraph): with only the first and last ids the model guessed, and its links opened the wrong paragraph (task-97). The model answers one JSON point per line, each citing paragraph ids. A cited id counts only if it lies inside a retrieved passage; any other is dropped, and the answer is `grounded` when at least one citation is left.

Every question and answer is saved in `paper_chat` / `chat_message` / `chat_citation`, visible to their author only and enforced by row-level security, so a follow-up has its context. The prompt carries verbatim every message the summary does not cover yet, up to 20 (a question with its READY answer; a FAILED answer and its question are skipped), and, when older turns exist, `paper_chat.memory`: a rolling summary of at most 150 words. After an answer is saved, a chat with more than 20 usable messages beyond the summary gets one detached summarization call (prompt `memory-v1`) that folds in all but the last 10, so a chat makes one summary call every six exchanges and a failed summary drops nothing; it is saved with a guard on the old `memory_through_message_id`, so two runs cannot overwrite each other with an older one, and a failure only logs. A failed answer is saved as `FAILED` with its message, so the chat shows it and offers "Try again". The answer runs detached from the response, as the reading modes do: it finishes and saves even if the browser leaves.

### Library search

`LibrarySearchService` (task-21, `apps/api/src/papers/`) embeds the question with `AiService.embed` (feature `SEMANTIC_SEARCH`, one `ai_run` row) before it opens the workspace transaction. Then one SQL query, filtered to the workspace, takes the closest passage (cosine) of each `INDEXED` paper among chunks of the current embedding model. Passages under `LIBRARY_SEARCH_MIN_SIMILARITY` are dropped, so a question the library cannot answer gets an empty state. The cut-off (0.64) was set on one real paper with Gemini; each search logs its closest similarity, without the question, to check it on more.

### Club sessions

A session is a club's meeting (task-32): a title, a time, a place, an online link or both, and a host. `GET /workspaces/:workspaceId/sessions` lists a club's upcoming sessions for its members, soonest first, and `GET /me/sessions` the caller's across all their clubs and labs (the home page); both return `ClubSessionListResponse`. Moderators and admins schedule with `POST /workspaces/:workspaceId/sessions` and edit with `PATCH /workspaces/:workspaceId/sessions/:sessionId`, which sends the whole session again; both return `ClubSessionResponse`. The host must be a moderator or admin of the club, and a new time must be in the future. The rules are in `apps/api/src/club-sessions/session-rules.ts`. `focusPaper` is always null until the club library (task-17); RSVP is task-44.

## Public paper catalog

The papers every signed-in user can browse (task-50, `apps/api/src/catalog/`): each `paper` row whose lookup found it. A club's private draft has no `paper` row, so it cannot appear, and nothing on a card says which clubs hold a paper, except the caller's own.

- `GET /papers`: `PaperFeedRequest` (`q`, `meaning`, `topic`, `sort`, `cursor`), returns `PaperFeedResponse`, 20 a page. `q` looks in the title, the authors and the abstract, and `meaning=true` also finds papers by what they are about ([Public search](#public-search)). "Quotes", `-word` and `OR` work as in a library search. Order: best match when searching, else newest year first; `sort=cited` puts the most cited first. Unknown topic: 400.
- `GET /papers/:id`: `PaperDetailResponse`, with the abstract, the DOI and up to 3 similar papers (those sharing the most subtopics). Unknown id: 404.

**Topics and takeaway.** When a lookup finds a paper, the `paper-describe` queue makes one AI call with its public title and abstract and saves 0 to 3 subtopics of the fixed list and one plain-English sentence (`apps/api/src/papers/describe/`). The call belongs to no club and no person, so it counts against no club's quota. Subtopics outside the list are dropped, a paper with no abstract, or one the model cannot put in plain words, gets no sentence, and a paper that already has a sentence or a tag is not asked about again. A sentence that is blank, too long or holds a link is asked for again; on the last try the subtopics are saved without it. The 3 tries are spread over 1.5 to 3 minutes, to outlast the provider's limit per minute; if all fail, the paper stays without them until the next club adds it. Without `GEMINI_API_KEY` nothing is written: the fake provider's text would stay in the catalog.

The words are also kept in `paper.search_text`, a column Postgres generates, with a GIN index (the table has no row-level security, so the index is usable): it answers when Meilisearch does not. `citation_count` comes from Crossref when a paper's details are looked up; arXiv has none.

## Public search

One search over public papers, people, clubs and institutions (task-111, `apps/api/src/search/`). PostgreSQL holds the data; Meilisearch holds a copy of its public part, made for searching. A club's library, notes and AI answers never go there: they stay in PostgreSQL under row-level security ([Library search](#library-search)). The choice of engine is explained in [`docs/search-plan.md`](docs/search-plan.md).

```text
write  -> PostgreSQL: the row, and a search_outbox row by trigger, in one transaction
             -> `search` queue, every 2 s, one job at a time -> Meilisearch
search -> API -> Meilisearch (ids) -> PostgreSQL (the cards, checked again) -> browser
              \-> PostgreSQL alone, when Meilisearch is off, slow or down
```

| Kind         | Looks in                                  | Filters                                    |
| :----------- | :---------------------------------------- | :----------------------------------------- |
| Papers       | title, authors, abstract, and the meaning | topic                                      |
| People       | name, institution, headline               | city, abroad, institution, field, verified |
| Clubs        | name, topics, description                 | in PostgreSQL, on the clubs found          |
| Institutions | name, short name                          | none; only `ACTIVE` ones are in the index  |

- **Words.** Every word must match. One wrong letter is forgiven from 4 letters, two from 8, and common spellings of one name (Layla, Leila) are synonyms (`index-settings.ts`). A search with `OR`, or of common words only, goes to PostgreSQL. At most 1,000 results.
- **Meaning, papers only.** The `search-embed` queue gives each found paper a vector, 100 per call, every minute; a trigger empties it when the title or abstract changes. With `meaning=true` the first 200 papers by keyword and the 50 closest in meaning become one list by reciprocal rank fusion (`fuse.ts`), so a paper both found comes first. The text embedded is `title: … | text: …`, the form the model reads documents in. Papers scoring under 0.8 are left out: a search for something we do not have finds nothing. The web app sends it on Enter only.
- **Query cache.** The vector of a search is kept in `search_query_embedding` (PostgreSQL), keyed by a hash of the normalized text and the model, and deleted 30 days after its last use. A cached search makes no AI call. A new one counts against 20 a minute per user and gets 1.5 s; past either, the search is by keyword.
- **As you type.** `GET /search/suggest` gives up to 4 papers and 3 of each other kind, by keyword, from the same services as the full lists.
- **Meilisearch down.** Meilisearch stops ranking after 150 ms and answers with what it has. A search waits 300 ms; after 3 failures in a row the API uses PostgreSQL for 30 s, then tries again. Searches that fail at the same time count as one, because one pause in typing sends four. Then there is no typo tolerance and no search by meaning, and the next page of a list that Meilisearch began answers 503, since PostgreSQL has another order. `/ready` does not depend on it. Without `MEILI_URL` the API uses PostgreSQL only.
- **Nothing is lost.** An outbox row is deleted only after Meilisearch confirms it, and the job sends the row as it is at that moment, so a repeat or a late run does no harm. After 10 minutes of failures it logs an error, "search index is behind": put the alert there.
- **Rebuild and repair.** A missing index is built at startup. Every night at 03:30 Asia/Beirut a job compares both sides and repairs differences. `npm run search:rebuild` fills a new index and swaps it in while the old one answers. After a change to `index-settings.ts` or to the documents, raise `INDEX_VERSION`.
- **Production.** The API needs a key with `search`, `documents.*`, `indexes.*`, `settings.*` and `tasks.get` on `cedarscholar_*`, not the master key, and the port must not be public. The free edition runs on one server; past what one holds, the choice is its paid edition or OpenSearch.

### Measured: quality

160 searches for 40 real papers among 2,699 (`npm run search:quality`, 2026-12-27): how often the right paper is in the first 10, and in brackets first. The descriptions were written by the same AI assistant that built the search, from each abstract, before seeing results.

| Search                          | Words of the title |     With a typo | Author with a typo | The idea in other words |
| :------------------------------ | -----------------: | --------------: | -----------------: | ----------------------: |
| PostgreSQL full-text (before)   |          98% (95%) |         0% (0%) |            0% (0%) |                 0% (0%) |
| PostgreSQL `pg_trgm`            |        100% (100%) |     100% (100%) |          90% (78%) |                 0% (0%) |
| Meilisearch, keyword            |          98% (98%) |       98% (98%) |          90% (83%) |                 0% (0%) |
| Meilisearch, meaning            |          95% (95%) |       93% (93%) |            3% (0%) |               90% (63%) |
| Meilisearch, its own mix        |          98% (98%) |       95% (95%) |            8% (3%) |               90% (63%) |
| **Both merged (what we built)** |    **100% (100%)** | **100% (100%)** |      **90% (83%)** |           **93% (65%)** |

Finding a paper by its idea gets harder as the catalog grows, because more similar papers compete: expect less with many more.

**Naming the title** in the embedded text took the last column from 88% (60%) to 93% (65%). To check it was not luck on 40 searches, Gemini wrote 183 more from other papers' abstracts. Half were used to choose between settings, the other half only to check, by meaning alone: 96% (75%) before, 98% (82%) after. The newer `gemini-embedding-2` was no better on that half (98%, 78%) and costs a third more. Those 183 are easier than our 40, since a model wrote them from the abstract.

**The limit of 0.8 for weak matches:** over all 223 searches the right paper scored 0.813 or more whenever it was in the first 50, and 16 off-topic searches at most 0.797. That gap is narrow, so measure again with more papers or another model.

### Measured: speed

102,699 papers, 20,831 of them with a vector (`npm run search:speed`, 2026-12-27): the time of one page of results as the API makes it, cards included and HTTP not, median / 95th percentile in ms. "20 users" is 20 searches running at every moment. All but 2,699 papers are made up from pieces of the real ones, so this says nothing about quality.

| Search                        | Three words, 1 user | Three words, 20 users | A common word, 1 user | A common word, 20 users |
| :---------------------------- | ------------------: | --------------------: | --------------------: | ----------------------: |
| PostgreSQL full-text (before) |             24 / 46 |             131 / 171 |             452 / 752 |           2,379 / 2,877 |
| Meilisearch, keyword          |             27 / 36 |             159 / 204 |               21 / 26 |               127 / 134 |
| Meilisearch, both             |             47 / 83 |             252 / 405 |               45 / 70 |               196 / 207 |

- **Where it helps.** PostgreSQL ranks every paper that has a common word, so that search slows down as the catalog grows. For rarer words both take the same time, most of it loading the cards: Meilisearch itself needs about 3 ms.
- **Not measured:** more than 103,000 papers, a server of its own (everything ran on one busy laptop), and the time of the AI call that the query cache saves.
- **Memory.** The index was 0.9 GB with Meilisearch limited to 1 GB, and a full rebuild took 5 minutes. A first version with a bigger index did not fit, and its last batches took up to two minutes each: give Meilisearch more memory than its index.
- **What the measurement changed.** `proximityPrecision: byAttribute` cut a three-word search inside Meilisearch from 20 to 3 ms and the rebuild from 17 to 5 minutes, with the same quality. Reading 200 instead of 1,000 matches by keyword made the combined search fit its 300 ms.

## Posts and the feed

A post (task-41, `apps/api/src/posts/`) has one of six categories, plain text of up to 3,000 characters, and one author: a person, or an institution when an admin of the whole institution posts as it. It is `PUBLIC`, or `WORKSPACE` and then only for the members of one club or lab.

- **Outside the club, its post does not exist.** Reading or deleting it answers the 404 of an unknown id, and posting in a club you are not in answers "Club not found." A `PUBLIC` post that names a club is refused with a 400, so a mistake never publishes to everyone what was meant for a club. Someone who leaves a club stops seeing its posts, their own included.
- **Who deletes a post:** its author (also after leaving its club: they can still open it, though it is no longer in their feed), an admin of the institution it is from, or, for a member's club post, that club's moderators and admins. A moderator deletes in the club's scope, and the club's `audit_log` records it (`CLUB_POST_DELETED`).
- **An institution posts publicly only**: it is not a member of any club. Its post names no person, so who posted or deleted it is in `audit_log` (`ORGANIZATION_POST_CREATED`, `ORGANIZATION_POST_DELETED`).
- **`GET /posts`** returns 20 posts a page, newest first, with a `(created_at, id)` cursor. Filters combine with AND: `category`, `visibility`, `workspaceId`, `organizationId` (the institution's own posts and those of anyone who lists it as an affiliation, which is self-declared, not verified), `authorId` (a person) and `since` (`day`, `week`, `month`). A club you are not in gives an empty page.
- **The query** is in `feed-query.ts`: the public half and each club's newest posts are read from their own partial index, then merged (`docs/DATABASE_DESIGN.md` §10).

Comments and reactions are task-59, saved posts task-108, attachments task-109.

## Reading lists

A person's own ordered lists of public catalog papers (task-33). They belong to the user, not to a workspace: `collection` and `collection_paper` have forced row-level security on `user_id`, and every access goes through `prisma.forUser`. A row carries its owner and points at its list with a composite foreign key `(user_id, collection_id)`, so it can never point at another user's list. Only a `Paper` can be saved: a club's private draft has no catalog entry. Each user has one default list, "Reading list", made the first time it is needed and never deleted.

- `GET /me/collections`: `CollectionListResponse`, the default list first, then the newest updated.
- `POST /me/collections`: `CollectionCreateRequest`, returns the `CollectionResponse` (201). At most 50 lists a user (400).
- `GET /me/collections/:id`: `CollectionDetailResponse`, the papers in the list's order, each with its copies in the clubs the caller is in. Unknown or another user's list: 404.
- `DELETE /me/collections/:id`: `CollectionDeleteResponse`; 400 for the default list.
- `DELETE /me/collections/:id/papers/:paperId`: 204, takes the paper out of that list, the default one too; 404 when it is not in it or the list is not the caller's.
- `PUT /me/collections/:id/order`: `CollectionOrderRequest` (every paper of the list once), returns the `CollectionDetailResponse`; 400 otherwise.
- `PUT /papers/:id/collections`: `PaperSaveRequest`, sets exactly which of the caller's lists hold the paper and returns `PaperSaveResponse`; a list it is added to gets it at the end. 404 for an unknown paper or a list that is not the caller's.

The club reader (`PaperReaderResponse`) carries the public `paperId` (null for a draft) and the caller's `viewerCollectionIds`, for its "Reading list" button.

## Shutdown

On SIGTERM the API stops in three steps (task-96), so a deploy loses no work:

1. **Jobs** (`onModuleDestroy`): `WorkerDrainService` stops every BullMQ worker from taking jobs and waits up to 20 s for the running ones, so a slow job cannot use up the time the open requests need.
2. **Requests**: Nest closes the HTTP server once the open requests are answered.
3. **Connections** (`onApplicationShutdown`): the queues, Prisma, Redis and SMTP close.

A job cut off in the middle is not lost: BullMQ gives it to another worker, but a model call it already made is paid for again. So the platform must allow time to finish: `stop_grace_period` is 30 s in `docker-compose.yml`, and a production host needs at least the same.

## Email

Every email goes through `MailService.enqueue` (task-77): it adds a job to the BullMQ `mail` queue and returns, so nothing in a request waits for SMTP and a failed email never fails the operation. Callers enqueue after their transaction commits. Only the sign-in link passes `{ required: true }`, because there the email is the operation. A worker renders the template from `packages/emails` (React Email: one branded layout, HTML and plain text from the same component; `npm run preview -w @repo/emails` serves a preview on :3003) and sends it over SMTP with nodemailer (`SMTP_URL`: Mailpit locally, any provider in production). A job gets 8 attempts with exponential backoff from 15 s and jitter (about half an hour, so a short mail outage delays an email instead of losing it); production refuses to start with a localhost `API_URL` (the one-click unsubscribe link calls it) or the public development `EMAIL_LINK_SECRET`; a job that runs out of attempts stays in Redis for 7 days as the dead-letter list and logs `mail job <id> (<template>) failed for good` once, which is the line an alert watches for.

Email is opt-in by category (task-77). `GET /me/email-preferences` returns `EmailPreferencesResponse` (`notifications`, `clubUpdates`, `news`, and `askNow`, whether to show the consent popover). `PUT /me/email-preferences` takes the full set of choices and where they were made (`POPOVER` or `SETTINGS`), saves them and returns the same shape. `POST /me/email-preferences/dismiss` (204) records "Not now", and `POST /me/email-preferences/shown` (204) records that the popover was shown, so it appears at most once every 60 days even when ignored. Everything starts off. The popover shows to an onboarded user who never agreed to anything, at most once every 60 days (`apps/api/src/email-preferences/email-rules.ts`); once any category is turned on it never shows again. Each change of a category adds one `email_consent_event` row (category, granted or revoked, source), never updated, as proof of consent; the preference row is locked while saving so two saves at once log against the right "before". Sign-in links and club invitations are always sent; a notification, club summary or news email must check `EmailPreferencesService.allows(userId, category)` first.

Every consented email carries an unsubscribe link (task-77). A mail job with `unsubscribe: { userId, category }` gets a footer line naming the category with "Unsubscribe" and "Email settings" links, and the `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` headers (RFC 8058), so mail apps can offer their own button. The token is `base64url(userId.category).base64url(HMAC-SHA256)`, signed with `EMAIL_LINK_SECRET` (required in production; outside it a public development value is used and a warning logged); it does not expire, so an old email still works, and rotating the secret invalidates every link. `POST /email/unsubscribe?token=...` (public, rate limited to 20 a minute, no session) serves both the web page's button (`/email/unsubscribe`, open signed in or out) and the one-click POST that providers send as `application/x-www-form-urlencoded` with the token in the query string; it returns `EmailUnsubscribeResponse` (`category`). There is no GET that changes anything, because mail apps open links to scan them. It locks the preference row like a save, turns the category off and adds an `email_consent_event` with source `UNSUBSCRIBE`; a second click, or a deleted user, changes nothing and still answers 200. `API_URL` is the API's public address for the one-click link. The sign-in email stays transactional, with no unsubscribe line.

The daily club summary (task-78) is one email per person per day at 08:00 Beirut time, for people with Club updates on. A BullMQ scheduler (`club-updates-daily`, `0 8 * * *`, `Asia/Beirut`) runs a `plan` job, timed by the occurrence it was due for (`opts.prevMillis`, not the job's creation time, which is a day earlier), that pages `email_preference` by `user_id` and queues one `send` job per person, with the job id `club-updates-<userId>-<day>` so planning twice queues each person once. The `send` job claims the day by inserting a `club_updates_email` row (`PENDING`; `ON CONFLICT DO NOTHING`), checks consent again, and reads what is new from `app.club_updates_for()`, a `SECURITY DEFINER` function that looks only at the clubs the person belongs to at that moment: sessions created in the 24 hours before the planned time, sessions changed in that window that are still upcoming, and papers added to the library in it (the window is half-open and fixed by the plan, so a late or retried send leaves later changes to the next day instead of listing them twice) (drafts are private and left out), at most 10 per club and kind. Nothing new sets the row to `EMPTY` and sends nothing; otherwise the email is queued through `MailService` and the row becomes `SENT`. If recording `SENT` fails, the retry queues the email again, but its mail job id is the person and the day (`club-updates-mail-<userId>-<day>`, kept two days after it is sent), so the queue drops the copy; a failed enqueue throws first and is retried. Times in the email are Beirut time.

## Notifications

The bell and its emails (task-52). A notification row is written **in the transaction of the action that causes it** (a join decision, a role change, a connection request, an achievement review) through `NotificationsService.create(tx, ...)`, which calls the `SECURITY DEFINER` function `app.notify`. The row and the action commit or roll back together, so nothing is lost when Redis is down; the unique `idempotency_key` (event id plus its time where the event can happen again) makes a re-run add nothing. After the commit, `NotificationsService.dispatch` adds an `email` job to the BullMQ `notifications` queue (job id `notification-email-<id>`, 5 attempts with backoff). The processor reads consent **at send time** (`EmailPreferencesService.allows(userId, 'NOTIFICATIONS')`) and the club membership as it is then: with no consent, or for someone who has since left the club, the row ends `SKIPPED`; otherwise it goes through `MailService.enqueue` with the unsubscribe footer and ends `SENT`. A sweeper job every 5 minutes re-queues any row still `PENDING` after 2 minutes, so an email the queue missed is sent late, not never. A crash between queuing the mail and marking the row makes a retry or the sweeper queue it again, but the mail job id `notification-<id>` is kept two days after sending (`MailService.enqueue`, `jobId`), so the queue drops the copy. Row-level security shows a person only their own rows, and a club's rows only while they are a member (a refusal is the exception: it is for a non-member).

`GET /me/notifications` returns `NotificationListResponse` (the newest 30 and `unreadCount`). `PUT /me/notifications/read` (204) marks them all read. Both run in `forUser`, so the policies apply. Kinds: `CONNECTION_REQUEST`, `CONNECTION_ACCEPTED`, `JOIN_REQUEST` (to each admin of an approval club), `JOIN_APPROVED`, `JOIN_REFUSED`, `ROLE_CHANGED` (not for one's own change), `ACHIEVEMENT_VERIFIED`, `ACHIEVEMENT_REJECTED`.

## Files

Avatars, post attachments and paper PDFs live in one private S3-compatible bucket (RustFS locally, Cloudflare R2 in production), with one `stored_file` row per object. Browsers upload straight to a signed PUT URL and the API never handles the bytes; the API then checks the object's size and first bytes before marking it READY. Reads go through `GET /files/:id/content`, which checks access and redirects to a signed link. An hourly BullMQ job deletes abandoned uploads. Full flow and rules: [`docs/DATABASE_DESIGN.md`](docs/DATABASE_DESIGN.md) §11.

## Rate limits and errors

Every route is rate limited (task-51), with fixed-window counters in Redis that all API instances share. Two global guards count each request: the first, before the session is read, per client IP (600 a minute, generous because a whole campus can share one address); the second, right after `AuthGuard`, per signed-in user (120 a minute). An expensive route adds its own limit with `@RateLimit({ limit, windowSeconds })`, counted per user or per IP when signed out; every route that calls a model uses `@RateLimit(AI_RATE_LIMIT)` (20 a minute). `@SkipRateLimit()` is only for the health check (`GET /`) and sign-out; sign-out keeps a per-IP limit of its own (60 a minute), counted before the session is read, so made-up cookies cannot flood the session lookup. A `@Public()` route counts per IP even for a signed-in caller, because `AuthGuard` does not read the session there. Over a limit the API answers 429 with `Retry-After`. If Redis fails or takes over 500 ms, these limits let the request through and log a warning; the sign-in and upload limits stay shut. That keeps public routes working; a signed-in request still fails, because its session is read from Redis first. The API-wide limits count on a Redis connection of their own (`LIMITER_REDIS_CLIENT`, named `cedar-api-limiter`, task-70), with no offline queue and a 500 ms command timeout: during a stall their commands wait on that connection only, never ahead of session reads or the sign-in and upload limits, which stay on the shared connection, and while the connection is down a command fails at once instead of queueing. The same holds for the moment before the connection is first ready, so a request in the first instants after a start is not counted. Client IPs come from Express's `trust proxy`, set by `TRUST_PROXY_HOPS`: 0 locally, the number of proxies in front of the API in production. An IPv6 client counts by its /64 network.

A member can also ask 20 AI questions an hour in each club (`QuestionLimitService`, task-28). Redis keeps a sorted set per member and club with the last hour's questions; one Lua script drops the old ones and takes a place, so questions sent at the same moment cannot pass the limit. A place is taken before the question is saved and given back when the AI fails or the question is refused (404, 409). If Redis fails, the question is refused: this limit protects the AI spend. Reading modes and searches by meaning are not questions: they stay under the per-minute limit and the club's monthly quota, so summaries still open with no question left.

Every error answers one shape, `ApiErrorResponse` in `@repo/contracts`: `{ statusCode, code, message, requestId, errors?, retryAfterSeconds? }`, from one global `ApiExceptionFilter`. An exception the code throws keeps its status and message; anything else (a Prisma error, a bug) is a generic 500, logged once on the server with its stack and the request ID. A validation error lists `{ field, message }` per problem. Each request has an ID, made by the API, in the `X-Request-Id` header and in the error body.

## AI provider

Every model call goes through `AiService` in `apps/api/src/ai/` (`embed` and `streamChat`), which writes one `ai_run` row per call with counts, cost and latency, never the prompt or the response. The provider is Google Gemini: `gemini-3.5-flash-lite` writes answers and `gemini-embedding-001` turns text into vectors of 1,536 numbers (the column type of `PaperChunk.embedding`, task-20). The models are code constants in `ai.constants.ts`, not settings, because a new embedding model means re-embedding every chunk. `GEMINI_API_KEY` is required only in production; without it the API uses a fake provider (no network, no cost), so laptops and CI need no key and no test calls Gemini. The key belongs to a Google project used by CedarScholar alone, with a $20 monthly spend cap that stops calls when reached.

**Batch calls where you can, to save cost.** `embed` takes a list: give it every text a job has (a paper's chunks, a set of queries) in one call, which sends up to 100 per request, instead of one call per text. Background work that no one is watching (the embedding worker, digests, recommendations, cached summaries) should go through the Gemini Batch API, which costs half the normal price and answers within hours; it is task-64. Live answers a user is reading stream through `streamChat`.

What leaves our system is listed in [Data privacy](#data-privacy-what-we-send-to-the-ai-provider). The key is meant to be on the paid tier, which does not use requests to train models. The AI code does not log prompts or answers.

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
- 2026-12-18 — A connection is one row per pair with the two user ids sorted (`userLowId`, `userHighId`, `requesterId`) under one unique key, not a requester/addressee pair — the database itself stops self-connections and two crossing requests, and asking someone who already asked you simply accepts.
- 2026-12-18 — A declined sender keeps seeing "Request sent" and can ask again only after 30 days; the decliner can ask at any time — declining stays private and kind, and the wait stops repeated asking.
- 2026-12-18 — The researcher profile endpoint (`GET /researchers/:id`) ships with connections as a small real profile (basics, affiliations, public achievements; clubs empty until task-10) — the connect button needs a real profile to stand on.
- 2026-12-18 — With `NEXT_PUBLIC_API_MOCKS` on, `GET /researchers/:id` answers only for the mock fixture people and passes real ids to the API — fake people stay fake, real people get real data and real buttons.
- 2026-12-18 — Demo people for trying connections are a script (`npm run db:demo -- add|remove`), not part of the seed, all under `@demo.cedarscholar.local` — they can be removed at any time without touching real accounts.
- 2026-12-18 — Accept and decline carry the request's id and answer 409 if the person sent a newer one; the id goes only to the person asked — an answer is about one request, and the sender never sees an id that could reveal a hidden decline.
- 2026-12-18: Inside `forWorkspace`, a read that reaches tenant rows from a public model (`include`, `select`, `_count`, at any depth) is refused rather than filtered, and `connect` is allowed only from a tenant row to a public row it points at by its own `<relation>Id` column. A refusal is loud and caught in development; a silent nested filter would hide which rows a query really returns. The relation map comes from the client's `_runtimeDataModel`, pinned by the unit tests.
- 2026-12-18: A tenant table that points at another tenant table uses a composite foreign key `(workspace_id, <parent>_id)`, so the database, not the scope, refuses a link across workspaces.
- 2026-12-18 — Directory search is a case-insensitive `ILIKE` on the name and the primary institution's short name, with no index — at a few thousand researchers a scan costs about a millisecond; trigger to revisit: the query gets slow or spelling-tolerant names are wanted (Mohammad, Mohamad, Muhammad), then `pg_trgm` with a GIN index.
- 2026-12-18 — The directory pages by keyset on (name, id), 20 at a time, like the connection lists — a page never repeats or skips someone when people join, and the cost does not grow with the page number.
- 2026-12-18 — The directory's field filter is hidden until research interests exist (task-25), and `verifiedOnly` is parsed as "true"/"false" (`z.stringbool`) — a filter with no data behind it would always answer nothing, and `z.coerce.boolean` read "false" as true.
- 2026-12-18 — Ending a connection is silent: the other person is not notified — notifications do not exist yet (task-52), and it matches how a decline is never shown to the sender.
- 2026-12-18 — Ending a connection deletes the row, so either person can ask again at once — no new status or migration, counts and mutuals drop by themselves, and someone who keeps asking is stopped by the existing 30-day wait after a decline.
- 2026-12-19 — Withdraw and remove stay one `DELETE` route, but the call names its target (`?target=CONNECTION`, default the request) and the API acts only on a pair in that state — the pair's current state alone would let a stale Withdraw end a connection without confirmation, or a stale Remove withdraw a newer request.
- 2026-12-18 — Every route is rate limited by two global guards on the existing Redis `RateLimitService` (per IP before the session lookup, per user after it, `@RateLimit()` for expensive routes), not `@nestjs/throttler` — the trigger recorded on 2026-12-06 fired, but throttler would need a third-party Redis store and leave two rate-limit systems; ours already shares counters and answers 429 with `Retry-After`.
- 2026-12-18 — The API-wide limits let requests through when Redis is down or slower than 500 ms, with a warning at most once a minute; sign-in and upload limits stay shut — a Redis outage should not take the public routes down as well (signed-in routes still fail, since sessions are read from Redis), and the Gemini project's $20 monthly spend cap still stops model spend (the workspace AI quota counts calls, not cost).
- 2026-12-18 — Rate limits live in the app, not at an AWS API Gateway or WAF — the edge sees only IPs, not users or what a route costs, and its config would be untested by CI; an edge rule (Cloudflare) against floods is a deployment task, added when the API is deployed.
- 2026-12-18 — One global exception filter gives every error the shape `{ statusCode, code, message, requestId }` (`ApiErrorResponse` in contracts), and anything that is not an `HttpException` becomes a generic 500 — no stack, query or path reaches a caller, and the request ID leads from a user's report to the log line.
- 2026-12-19 — Sign-out skips the API-wide limits but keeps its own per-IP limit (60 a minute), counted before the session is read — a busy campus can never block signing out, and a flood of made-up cookies is stopped before it costs a session lookup each.
- 2026-12-18 — Compose project, database and root package renamed to `cedarscholar`; the starter's name stays only in the README's credit — the product has its own name now; existing checkouts get new Docker volumes and must update `DATABASE_URL` once.
- 2026-12-19 — One pending join request per person and club is a partial unique index on `join_request (workspace_id, user_id) WHERE status = 'PENDING'`; cancelling deletes the request, a decision keeps it with who and when — the database refuses a duplicate even on a double click, and someone rejected can ask again later.
- 2026-12-19 — Joining needs a finished profile, like creating a club — admins decide on a name and a headline, and members appear in the member list.
- 2026-12-19 — Changing a role locks the club's admin rows (`SELECT ... FOR UPDATE`) before counting them — two admins demoting each other at once could otherwise leave a club with none.
- 2026-12-19 — An approval can be undone for 15 minutes, and only while the person is still a plain member — it is for a misclick; taking someone out later is removing a member, a separate feature.
- 2026-12-19 — A club session stays in the upcoming lists for two hours after it starts — it has no end time, and someone arriving late still needs the room or the link.
- 2026-12-19 — A rating locks its club's row, then writes the rating, the counters and `rankScore` in one transaction — counters stay exact under concurrent ratings and double clicks, and only ratings of the same club wait for each other.
- 2026-12-19 — Sub-score sums and counts live on `workspace` next to `ratingCount` — the club page is public, so its averages must not need a read of members' private ratings.
- 2026-12-19 — A nightly job recounts every club from `club_rating` and rewrites all scores with a fresh C — it repairs counters a deleted account leaves behind, and new clubs get C instead of 0.
- 2026-12-18: A paper added by DOI or arXiv ID appears in the library at once, with its identifier as the title, and a background job looks up its title, authors and year from Crossref or arXiv; a wrong identifier shows as failed afterwards. Chosen for a better user experience over waiting 1 to 2 seconds for the lookup during the add (task-17).
- 2026-12-18: An uploaded PDF with no DOI is a private draft of its workspace, and nobody types its title: it shows "Untitled" until indexing (task-20) reads the title from the PDF. Chosen to stay adaptable; to be reviewed in task-20, which decides how the title is read, or switches back to asking for it in the add dialog (task-17).
- 2026-12-18: A paper's PDF opens only for members of its workspace: the file record carries the workspace id (`StoredFile.workspaceId`, required for `PAPER_PDF`), so the check is one column. Letting an admin share a PDF outside the club was considered and left out: the library is private by the spec, and serving published PDFs to everyone would be redistribution; the public catalog entry (title, authors, DOI link) is what outsiders see (task-17).
- 2026-12-18: The same paper added twice to one workspace is refused with 409 "already in this library", one row per paper per workspace (task-17).
- 2026-12-20: Two clubs adding the same new paper at once share one catalog row: the insert skips a duplicate (ON CONFLICT DO NOTHING) and reads the row back, since a failed insert would abort the transaction. Any file that is not an avatar is served with Cache-Control: no-store, so a second account on a shared browser cannot open a club's PDF from the cache (task-17, review).
- 2026-12-20: A PDF draft's title is read from the PDF, never asked for and never sent to the AI: the PDF's own Title field, else the largest upright text on page 1 (arXiv's sideways margin stamp left out), else it stays "Untitled". Tried on two arXiv papers whose Title field was empty; both got their real title. Closes the task-17 line above (task-20).
- 2026-12-20: An arXiv paper is indexed from arXiv's own PDF, which is free to read; a DOI paper from its title and abstract only, shown as "Indexed (abstract only)". Fetching DOI papers' open-access copies (Unpaywall) was left out for now (task-20, decided by Jihad).
- 2026-12-20: When a club has used its monthly AI calls, indexing stops: the paper shows the limit message and when the calls renew, and Retry works again after that. Indexing is counted against the same limit as every other AI call (task-20, decided by Jihad).
- 2026-12-20: PDFs are read in a child Node process rather than in the API: PDF.js is an ES module that loads its worker with a dynamic import, which the CommonJS API under Jest cannot run, and a separate process with a time and memory limit keeps an untrusted file from stalling the API (task-20).
- 2026-12-20: The vector index on `paper_chunk` is partial (`WHERE embedding IS NOT NULL`): Prisma ignores partial indexes when it compares the schema with the database, so the migrations check stays empty (task-20).
- 2026-12-19 — The API connects as `cedar_app`, not the owner; tenant tables have `FORCE ROW LEVEL SECURITY` with policies on `app.workspace_id` and membership — the owner skips every policy, so RLS would otherwise do nothing.
- 2026-12-19 — `membership` stays readable by everyone, with writes limited to the club in scope — who is in which club is public directory information, and hiding it would add a transaction to every workspace request.
- 2026-12-19 — A test fails CI when a table with `workspace_id` has no forced RLS and policy — new tenant tables cannot ship without the second lock.
- 2026-12-20 — The club tables get their own RLS (`join_request`, `workspace_paper`, `stored_file`, `club_session`, `club_rating`), and the two jobs that span every club (the nightly ranking, the file cleanup) read through `SECURITY DEFINER` functions that return totals or file ids only — a club rating stays private to its author, and no job needs a role that skips RLS.
- 2026-12-20 — Email is opt-in by category, asked by a popover at most every 60 days and recorded per change — the team lead's call: no unwanted email; proof of consent for EU members of the diaspora (task-77)
- 2026-12-20 — Email goes through one MailService queue and SMTP (nodemailer), Mailpit locally — sending never blocks or fails an operation, and any provider works in production (task-77)
- 2026-12-20 — Email templates are React Email components in packages/emails — one branded layout, HTML and text from the same component, a preview server (task-77)
- 2026-12-20 — A notification is written in the transaction of the action that causes it, through app.notify, and its email is a job with a 5-minute sweeper — nothing is lost when Redis is down and nothing is sent twice by a re-run (task-52)
- 2026-12-20 — The club updates email is one daily summary at 08:00 Beirut, built per person from the clubs they are in at send time — fewer emails, and nothing from a club they left (task-78)
- 2026-12-21 — Reading modes send the whole paper, not retrieved chunks — a summary needs all of it and Gemini Flash takes a whole paper; Ask this paper (task-27) is where retrieval belongs (task-22)
- 2026-12-21 — A reading mode is cached per paper, mode, prompt version and model, and only one request generates it; the others wait for the result instead of watching it stream — no model call twice, no Redis pub/sub for now (task-22)
- 2026-12-21 — The model answers one JSON point per line, so points stream as they are written and every citation is checked against the paper's paragraph ids (task-22)
- 2026-12-22 — A reading answer is saved only after the model stops on its own; one cut short (token limit, recitation, no reason) is FAILED and tried again by the next open — a club never keeps a partial answer as complete (task-22)
- 2026-12-22 — Ask this paper searches only that paper's chunks exactly, with no vector index — about 100 chunks need none, and an index filtered by club can return too few (docs/schema-review.md section 7) (task-27)
- 2026-12-22 — A chat sends the messages its summary does not cover verbatim (10 to 20) and older ones as a rolling summary, refreshed once every six exchanges — follow-up questions work in a long chat without sending all of it, and without a summary call per answer (task-27)
- 2026-12-22 — A question the paper's passages are not close to gets "No source found" without asking the model to answer: the question's embedding is still made (and metered, so it counts toward the club's monthly AI calls), but no answer is generated and none is invented (task-27)
- 2026-12-22 — remainingQuestions leaves the ask response until task-28 builds the per-member hourly limit (task-27)
- 2026-12-21 — Library search compares every passage of the club and does not use the HNSW index — that index holds all clubs, so for a club with 100 of 21,100 passages it returned 1 result of 50; the exact comparison is complete and took 1 ms for 100 passages and about 27 ms for 4,500. Revisit with `hnsw.iterative_scan` if one club passes tens of thousands of passages (task-21)
- 2026-12-21 — Library search hides passages under 0.64 cosine similarity — measured with `gemini-embedding-001` on "Attention Is All You Need": 7 questions it answers scored 0.656 to 0.814, 5 it does not 0.542 to 0.624. The gap is narrow and it is one paper, so check it on more (task-21)
- 2026-12-22 — A sweep every 5 minutes re-queues paper lookups PENDING for over 5 minutes — a lookup lost when Redis was down is retried, and the job id keeps a second copy out of the queue while its lookup is waiting or running; a FOUND or NOT_FOUND paper is not looked up again (task-74)
- 2026-12-22 — The hourly file cleanup also removes paper PDFs no paper points at, after the same 24 h grace — a PDF left behind when its storage delete failed does not stay forever. Each file is first claimed under a row lock (`app.claim_abandoned_file`), and adding a PDF reads it `FOR SHARE`, so a PDF attached while the job runs is kept (task-75)
- 2026-12-22 — Keyword search reads a generated `tsvector` column on `paper_chunk`, not `WorkspacePaper.full_text_tsv` (PROJECT_CONTEXT.md section 6) — a snippet needs the passage and its paragraph id, which the chunks already have, and the text is not stored twice. Finding the matches among 4,500 passages took 42 ms with the column and 1,943 ms without it; the whole search about 100 ms (task-24)
- 2026-12-22 — No GIN index on that column — with row-level security the app's role cannot use one (`@@` is not leakproof, so Postgres checks the policy first); the plan reads the club's passages through `paper_chunk_workspace_id_idx`, and an unused index would only slow indexing. Revisit if one club passes tens of thousands of passages (task-24)
- 2026-12-23 — The 20 questions an hour are a sliding hour in a Redis sorted set, not the fixed-window counter of `RateLimitService` — a failed answer is removed by its id, so giving it back late or twice cannot lower a newer hour's count, and nobody can ask 40 questions around the turn of a window (task-28)
- 2026-12-23 — Only Ask this paper counts as a question; opening a reading mode does not, even when it is written for the first time — its answer is shared by the whole club and cached, so one member should not pay for it with their questions (task-28)
- 2026-12-23 — A private paper note is its author's only, hidden from moderators and admins too; a shared note can be deleted by its author or by a `MODERATOR` or `ADMIN`, and edited by its author only — a club can be moderated without anyone reading private notes or rewriting a member's words (task-31)
- 2026-12-23 — Deleting a paper note blanks its text and keeps the row — replies stay under a "Note deleted" line, the words are really gone, and a reply written at the same moment is not lost (task-31)
- 2026-12-23 — The pinned critique is an existing shared top-level note, one per paper by a partial unique index — no second kind of text to write and moderate. It stays pinned when its author edits it, marked "edited", so a typo fix does not need a moderator (task-31)
- 2026-12-23 — Renaming a club keeps its slug, and a settings save sends only the fields that changed — old links keep working, and a page left open does not undo another admin's edit (task-49)
- 2026-12-23 — The seed ships full papers already indexed, only ones whose arXiv page shows CC BY or CC0, built once by `npm run demo:papers` with the app's own extraction and chunking code — the demo needs no download or indexing, the repo is public, and a test fails when the stored chunks no longer match the code (task-29, open licences decided by Jihad)
- 2026-12-23 — The demo papers' vectors come from the real embedding model or are left out, never from the fake provider — fake ones would look indexed and match no real question; if they are missing, the seed says so (task-29)
- 2026-12-24 — The API-wide limiter has its own Redis connection with no offline queue and a 500 ms command timeout — during a Redis stall its commands wait on that connection only (500 ms, then the request goes through) and fail at once while it is down, instead of queueing ahead of session reads, sign-in and uploads, which keep failing closed (task-70)
- 2026-12-23 — "Continue reading" has its own table, `paper_read` (one row per member and paper), instead of being derived from chats or notes — opening a paper is its own fact, and most readers never ask or write anything (task-18)
- 2026-12-23 — Opening a paper is recorded by its own `PUT .../read`, not by `GET .../text` — the web app repeats that GET on its own (window focus), and a GET should not write (task-18)
- 2026-12-23 — Home is no feed: my reading, my clubs, clubs to join, sessions and recently verified achievements — posts are a stretch goal (task-41), and home called endpoints that do not exist (task-18)
- 2026-12-24 — A paper's rating in a club is the plain mean, with no Bayesian score (that ranks clubs), and every member can read the club's rows while writing only their own (RLS) — the average is computed on read, so there are no counters to keep in step (task-34)
- 2026-12-24 — The institution leaderboard is a table rewritten nightly by a second job on the `ranking` queue, not a materialized view or a count per request — Prisma can type and migrate a table, and one delete and insert keeps readers on the old ranking until the new one commits (task-35)
- 2026-12-24 — Only `ACTIVE` institutions are ranked and listed — a suspended institution is hidden everywhere else (task-35)
- 2026-12-24 — A reading list belongs to a user, with row-level security on `user_id` and a composite key from each row to its list — saving is personal, and no bug can put a paper into another person's list (task-33)
- 2026-12-24 — The default "Reading list" is made on first use with ON CONFLICT, not at sign-up — existing accounts get one without a data migration, and two first requests still make one (task-33)
- 2026-12-24 — A save locks all of the caller's lists and appends after the last position; a removal leaves a gap — two saves at once get distinct positions with no renumbering (task-33)
- 2026-12-24 — A subtopic is named by its slug on the wire, never by id or name — the list is fixed and seeded, so slugs are stable across databases and readable in a URL (task-25)
- 2026-12-24 — A club's topic tags are public directory information, readable outside its scope and written by its admins only — the cards and the directory filter show them to everyone (task-25)
- 2026-12-24 — New papers are tagged, and papers filtered by topic, in task-50; until then only the seeded papers carry tags — the public catalog they belong to is not built yet (task-25)
- 2026-12-24 — Screens of stretch features (posts and saved posts, recommendations, AI search and summaries of public papers, key terms, collaborator suggestions, session prep, library-wide ask, CV extract) are removed with their contracts, not hidden — no screen may show invented data, and a stretch task that is picked up brings its screen back from git history (task-36)
- 2026-12-24 — The mock API answers only `GET /papers` and `GET /papers/:id` until task-50 builds the catalog, then the folder and `NEXT_PUBLIC_API_MOCKS` go (task-36)
- 2026-12-25 — The public catalog lists only papers whose lookup found them; the others still open by id — until then a row is an identifier someone typed, and showing it could publish what a club is looking at (task-50)
- 2026-12-25 — Catalog search is Postgres full-text on a generated column with a GIN index, over title and abstract only — no AI call, and unlike `paper_chunk` the table has no row-level security to rule the index out (task-50)
- 2026-12-25 — Catalog cards carry no publication date and no institutions — Crossref and arXiv give us a year and author names; the date a club added a paper is not public (task-50)
- 2026-12-25 — The mock API and `NEXT_PUBLIC_API_MOCKS` are gone: every screen runs on the real API — ends the 2026-12-05 setup, and a new screen comes with its endpoint (task-50)
- 2026-12-25 — A club's library is filtered by topic in the browser, not by the API — the list already comes whole, and only the topics in it are offered (task-50)
- 2026-12-25 — The demo papers' citation counts are OpenAlex's on this date, written in the seed — arXiv, where their lookup would go, gives no count, and an invented one would be false data about a real paper (task-50)
- 2026-12-25 — AI gives a new public paper 0 to 3 subtopics, not at least 1 — our list has 41 and does not cover every field, and a wrong topic is worse than none (task-50)
- 2026-12-25 — The takeaway comes from the same AI call, made once when the paper is found and marked as AI-generated on the paper's page — one call per paper, whoever adds it, and never written from a title alone (task-50)
- 2026-12-25 — Whoever requested an institution becomes its first whole-institution admin on approval, in the same transaction — until now admins came only from the seed, and the requester is the one person known to care about it (task-55)
- 2026-12-25 — Two institutions cannot be requested under one name by an advisory lock and a check, not a unique index — a rejected name must be free to ask again, and this needs no migration (task-55)
- 2026-12-25 — Institution admins are set as a whole list, with the list the caller saw, under a lock on the organization row — two admins editing at once get a 409 instead of undoing each other, and the right to write is checked after the lock (task-55)
- 2026-12-25 — An institution keeps its last whole-institution admin by a deferred constraint trigger, not only a check in the API — admin rows cascade when an account is deleted, and a rule in one service would not see that (task-55)
- 2026-12-26 — On shutdown, workers drain in `onModuleDestroy` and connections close in `onApplicationShutdown` — `@nestjs/bullmq` waits for its workers only in the last step, after Prisma had closed, which cut off saves and paid for model calls twice (task-96)
- 2026-12-26 — `organizationId: null` on `PATCH /me` removes the primary affiliation; past ones stay as secondary — old achievements were done there (task-94)
- 2026-12-26 — Ask passages label every paragraph (or the first and last, when a passage cannot be split), rebuilt from the reader's text when the prompt is made, not stored on the chunk — it needs no migration and no new embeddings, so papers already indexed are fixed too (task-97)
- 2026-12-27 — Public search uses Meilisearch, for papers, people, clubs and institutions; PostgreSQL stays the source of truth and the fallback, and club content never leaves it — typo tolerance, results as you type and search by meaning in one engine, designed for a few million papers; today's data alone would not need it (task-111)
- 2026-12-27 — Triggers fill `search_outbox`, not calls in the services — about ten services and some raw SQL write this data, and a forgotten call would leave the index wrong without an error (task-111)
- 2026-12-27 — Meilisearch returns ids only, and PostgreSQL loads the cards and checks that they are public — an index that is behind can miss a result but not show a deleted one (task-111)
- 2026-12-27 — The vectors of searches are cached in PostgreSQL, not Redis — they survive a restart, take no memory from the queues, and one read by key costs far less than the AI call; results are not cached, since cards hold the viewer's own lists (task-111)
- 2026-12-27 — Keyword and meaning are two searches merged by rank, not Meilisearch's own hybrid — its mix found 8% of misspelled authors in the first 10, ours 90% (task-111)
- 2026-12-27 — Public paper vectors stay on Gemini, not Qwen3 Embedding 8B through OpenRouter, which the scraper project uses — for 40 ideas among 831 papers, by meaning alone, Gemini had the right paper in the first 10 for 39, Qwen for 34 with the scraper's stored vectors and at best 37 with new ones; Qwen costs a fifteenth as much, but all 2,695 imported papers cost about 13 cents with Gemini (task-111)
- 2026-12-27 — A public paper is embedded as `title: … | text: …`, not as plain text — ideas found in the first 10 went from 88% to 93% at the same cost; an AI re-ranking of the results was not tried, it would add a model call to every new search (task-111)
- 2026-12-27 — A small HTTP client of our own for Meilisearch — the official one is ESM only, and the API builds to CommonJS (task-111)
- 2026-12-27 — The feed is one route, `/posts`, not one under each club, and the service checks membership — it mixes public posts with those of all the reader's clubs, as "my sessions" does (task-41)
- 2026-12-27 — An institution posts publicly only, and `audit_log` keeps which admin did it — an institution is in no club, and its post shows no person (task-41)
- 2026-12-27 — `post` has only the columns something writes today; unit authors, attachments and the AI mark come with their features — a column nobody fills cannot be tested, and attachments first need a rule for when the attached item is deleted (task-41)
- 2026-12-27 — The feed reads each club's newest posts with a lateral join, and the read policy lists the reader's clubs once per query — one scan over several clubs checked every club post one by one: 83 ms against 0.5 ms on 60,000 posts (task-41)
- 2026-12-31 — Anyone with a complete profile can publish; we check that a paper is genuine research, not its results, and platform admins decide doubtful ones within 3 days — endorsement, as on arXiv, shuts out the students and independent researchers we are for (task-113)
- 2026-12-31 — Two community papers a person in 30 days; sending a refused one again does not count — each one can cost a person's time, and the limit is easy to raise (task-113)
- 2026-12-31 — Titles, authors, abstracts and labels will be readable without an account; the PDF is as its author chooses — people find papers through search engines (task-113, built in task-124)
- 2026-12-31 — By default a club's admins and moderators publish under its name, and a member's paper always needs approval — it is the club's reputation, and its admins can relax both (task-113)
- 2026-12-31 — A community paper waits in `paper_submission`, not in `paper` with a status — every row of `paper` is public and read in many places, and one forgotten filter would show an unchecked paper (task-113)
- 2026-12-31 — A paper's label comes from the type in its Crossref or DataCite record, not from having a DOI — 21% of a sample of papers with a DOI from Lebanese universities are preprints (task-113)
- 2026-12-31 — Only the same full name, or a confirmed ORCID iD, puts a paper on a profile at once; one account per author — names are typed by hand, and 12% of author entries have an ORCID iD (task-113)
- 2026-12-31 — Co-authors confirm or object after a paper is out, and never hold it back — one unreachable author would block it for good, and the addresses are typed by the uploader (task-113)
- 2026-12-31 — A club's admins choose who adds papers to its library: moderators and admins (the default, as before) or every member; the rule is checked in the services, not by `@WorkspaceRole` — it depends on the club, and the upload of a PDF needs the same answer (task-117)
- 2026-12-31 — Only moderators and admins remove a paper, also when a member added it — everyone's notes, chats and ratings on it are deleted with it (task-117)
- 2026-12-31 — A platform admin's decision on a paper is one database function, and `cedar_app` has no other way to change a submission or an authorship — nobody can accept their own paper, and of two admins the first stands (task-114)
- 2026-12-31 — An admin can move an author from one account to another, but must name the account that loses it — a name match can put a paper on the wrong profile first, and an admin must not take it away without noticing (task-114)
- 2026-12-31 — "Add my paper" accepts at once only when the person's full name (two whole words or more) is the name of exactly one author, whatever the accents, case, hyphens or order, and nobody has that author; an initial, another spelling, a missing word, a name listed twice, an author already taken or no similar name goes to a platform admin — a name is typed by hand, so the check only accepts what leaves no choice (task-115)
- 2026-12-31 — Papers from SSRN, Zenodo, figshare, OSF and arXiv are never labelled Published, whatever their record says — Crossref records 242,108 SSRN preprints as journal articles (task-115)
- 2026-12-31 — The label is worked out from `paper.type`, with no `label` column; a paper whose type is unknown has no label — one fact in one place, and no label is better than a wrong one (task-115)
- 2026-12-31 — A DOI that is not a paper (a dataset, a whole journal) stays out of the catalog, similar papers and search — anyone could otherwise fill the public list with them (task-115)
- 2027-01-01 — A preprint posted on another site can be added by its DOI or arXiv ID without our checks, whatever author names it has there; people can report it (task-118) — it is already public, we only list it with its label and a link, and checking who wrote every preprint would need a person each time (task-115)
