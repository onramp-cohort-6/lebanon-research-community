# CedarScholar ER diagram

All 53 tables of the data model in one diagram. It is generated from the four views in [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) §7, which stay the source of truth: change a table there, then regenerate this file. The reasons behind each table and column are in that document.

How to read it:

- `||--o{` is one-to-many, `||--o|` is one-to-zero-or-one, `|o--o{` is an optional one-to-many.
- A column comment starting with `NEW` marks a table or column that the spec does not have.
- Faculties, schools, departments and divisions are `OrganizationUnit`s that nest through `parentId`; `Organization.parentId` links one real organization under another, such as a subsidiary (`DATABASE_DESIGN.md` §8).
- Column names are the Prisma field names; the database uses singular snake_case table and column names (`DATABASE_DESIGN.md` §10).
- The MCP tables are planned for the stretch goal (`DATABASE_DESIGN.md` §9).
- `StoredFile` holds metadata for every uploaded object; the bytes live in the S3-compatible bucket (`DATABASE_DESIGN.md` §11). `StoredFile` and the avatar column exist today; `PostAttachment` and `WorkspacePaper.pdfFileId` arrive with posts and workspaces.

GitHub draws the diagram below. On a large screen, open it full screen with the button in its top-right corner.

```mermaid
erDiagram
  User ||--o| ResearcherProfile : "has"
  User ||--o{ StoredFile : "uploads"
  StoredFile |o--o| User : "avatar of"
  StoredFile ||--o{ PostAttachment : "attached as"
  Post ||--o{ PostAttachment : "has files"
  StoredFile |o--o{ WorkspacePaper : "PDF of"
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
  User ||--o{ PaperNote : "writes"
  PaperNote |o--o{ PaperNote : "replies (one level)"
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
  PostAttachment {
    uuid postId PK "FK Post"
    uuid fileId PK "FK StoredFile, unique"
    smallint position "0..3"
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
  Workspace {
    uuid id PK
    text slug UK
    text name
    text kind "CLUB, LAB"
    text joinPolicy "OPEN, REQUEST, INVITE"
    uuid organizationId FK "required when LAB"
    uuid unitId FK "NEW column: nullable, same organization"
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
    uuid pdfFileId FK "nullable: StoredFile PAPER_PDF"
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
    uuid userId FK "the author"
    uuid parentId FK "null: top level; replies one level deep"
    text visibility "PRIVATE, WORKSPACE"
    text body "empty once deleted"
    text paragraphId "nullable: the passage, s2p3"
    timestamptz pinnedAt "one per workspacePaperId"
    timestamptz editedAt
    timestamptz deletedAt
  }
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
    timestamptz createdAt "NEW column"
  }
  AuditLog {
    uuid id PK
    uuid actorId FK
    uuid workspaceId FK "nullable"
    uuid mcpClientId FK "NEW column: nullable"
    text action "e.g. ACHIEVEMENT_VERIFIED, MCP_TOOL_CALL"
    jsonb detail "ids and counts only, never content"
  }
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
