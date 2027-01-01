# CedarScholar: project context

> **In one sentence:** CedarScholar is a research community for Lebanon and its diaspora. Researchers connect and show achievements their institutions have verified. They form rated research clubs. Inside each private club or lab, they read papers with AI help (summaries, plain-English explanations and questions answered from the paper), and that AI help stays inside the workspace.

This file is the shared context for the project. Give it to a teammate, a reviewer or an AI assistant before asking them to work on CedarScholar. It describes the **current design**. Where that design differs from the first draft in `idea.txt`, the current design wins (see [Changes from the original idea](#11-changes-from-the-original-idea)).

---

## 1. Why it exists

| Problem                                                                                                                                                                                                                  | What CedarScholar does about it                                                                                                                 |
| :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------- |
| Lebanon's research community is scattered across universities (AUB, LAU, USJ, LU, Balamand), CNRS-L, startups, independent researchers and the diaspora. There is no shared place to find peers or compare achievements. | A public **community directory** of researchers and institutions, peer **connections**, and an **achievement ledger** that institutions verify. |
| Reading and journal clubs live in WhatsApp groups, with no paper archive, no continuity and no way to tell good clubs from dead ones.                                                                                    | **Research clubs** with a shared paper library, sessions, membership rules and a **fair rating system**.                                        |
| Dense papers are hard for students and people from other fields. Labs also need their unpublished drafts kept confidential.                                                                                              | **AI reading help** inside each workspace, built so that no paper text, embedding or AI answer ever crosses from one workspace to another.      |

**Who it is for**

- **People:** university students, professors, independent researchers and Lebanese scientists abroad.
- **Groups:** university faculties and departments, R&D labs, startup hubs and clubs that users create themselves.

**Course context:** this is the team project (3 people, 5 weeks) for the ForwardMena backend program. It is a multi-tenant AI web app built on the instructor's starter kit.

---

## 2. Core concepts (glossary)

| Term                   | Meaning                                                                                                                                               |
| :--------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Workspace**          | The tenant. It has a `kind`: `CLUB` or `LAB`. Every private thing (papers, notes, AI output, ratings, sessions) belongs to exactly one workspace.     |
| **Club**               | A workspace with `kind = CLUB`. Any user can create one. Example: _Beirut AI Paper Reading Club_.                                                     |
| **Lab**                | A workspace with `kind = LAB`. It must belong to an Organization and may belong to one of its units. Example: _AUB AI & Data Science Lab_.            |
| **Reading list**       | A user's own ordered list of papers, not a workspace. Each user has one default list. (There is no personal workspace: task-63.)                      |
| **Organization**       | A university, company, research center, NGO or government body. It is public and is **not** a tenant.                                                 |
| **Organization unit**  | A faculty, department or division inside an Organization. Units can nest.                                                                             |
| **Organization admin** | A user who can verify achievements and post for an Organization (or for one of its units).                                                            |
| **Membership**         | A user's role in a workspace: `ADMIN`, `MODERATOR` or `MEMBER`. One user can hold memberships in many workspaces.                                     |
| **Join policy**        | How people get into a workspace: `OPEN` (join at once), `APPROVAL_REQUIRED` (join request, then an admin decides) or `INVITE_ONLY` (invitation).      |
| **Paper**              | Catalog metadata (title, authors, DOI and so on). It is either **public** or a **private draft** owned by one workspace.                              |
| **Workspace paper**    | One workspace's private copy of a paper. It holds the file, the full text, the AI index status and everything members add to it.                      |
| **Paper chunk**        | A passage of a workspace paper together with its vector embedding. Semantic search and question answering run over chunks.                            |
| **Achievement**        | A publication, grant, award, patent, conference talk or dataset. It is self-reported until an admin of the named organization verifies or rejects it. |
| **Topic / subtopic**   | A two-level tag tree. Profiles, clubs and papers are tagged with subtopics, which drive filters and recommendations.                                  |

---

## 3. Roles and permissions

### Inside a workspace

| Role        | In a club       | In a lab                       | Can do                                                                                                                                                                                    |
| :---------- | :-------------- | :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADMIN`     | Founder or lead | Director or chair              | Everything below, plus: change settings and join policy, approve or reject join requests, send invitations, change roles, and decide whether external AI tools may access the workspace.  |
| `MODERATOR` | Moderator       | Professor or senior researcher | Add and manage papers, run AI summaries, host sessions, pin a critique on a paper.                                                                                                        |
| `MEMBER`    | Member          | Student or junior researcher   | Read papers and AI output, search by keyword or by meaning, ask the paper questions, write notes, and rate papers and the club. Add papers too, if the club's admins allow it (task-117). |

### Platform-wide

- **Any signed-in user:** edit their profile, connect with people, log achievements, create clubs, post publicly and browse the directory.
- **Organization admin:** verify or reject achievements that name their organization, and post as that organization.

---

## 4. Features

### 4.1 Community directory and profiles (public)

- Browse researchers and institutions. Filter by field, city (including "abroad"), affiliation, and whether someone has verified achievements.
- **Profile:** headline, bio, city, ORCID, Google Scholar and website links, interests, affiliations (one primary), verified achievement count, connections and clubs. Clubs are shown with directory information only.
- **Connections:** send, accept, decline and withdraw. Two rules: you cannot connect to yourself, and if A has already sent a request to B, B cannot send a separate one back to A.
- **Institution leaderboard:** institutions ranked by verified achievements in the last 12 months, refreshed nightly.

### 4.2 Achievement ledger and verification

- Users log achievements of type `PUBLICATION`, `GRANT`, `AWARD`, `PATENT`, `CONFERENCE` or `DATASET`, with a DOI or URL as proof and the organization it relates to.
- Status flow: `SELF_REPORTED` → `PENDING` → `VERIFIED` or `REJECTED` (a rejection includes a reason).
- **Only an admin of the named organization can verify an achievement.** Verified entries show "Verified by AUB" (or the relevant organization) on the profile.

### 4.3 Research clubs

- Create a club with a name, description, subtopic tags, cadence (weekly, monthly…), city or online, and a join policy.
- **Joining:**
  - `OPEN`: you become a member immediately.
  - `APPROVAL_REQUIRED`: you send a join request with a message, and an admin approves or rejects it. A user can have only one pending request per workspace, and can cancel it.
  - `INVITE_ONLY`: an admin sends an invitation by user or by email. Each invitation has a token, a role and an expiry date.
- **Sessions:** a title, a time, a place or online link, a host and an optional focus paper. RSVP (going, maybe, not going) is a stretch goal.
- **Members page:** a join-request queue showing each applicant's message, achievement count and mutual connections. Admins change roles inline and can undo an approval.

### 4.4 Fair ratings and rankings

- **Club rating:** 1–5 stars, optional sub-scores for clarity, activity and mentorship, and an optional written review.
  - Only **active members** can rate. Non-members get `403`.
  - **Admins and founders cannot rate their own club.**
  - Each member has one rating per club, which they can edit.
- **Paper rating:** 1–5 stars, one per member per paper, inside the workspace.
- **Bayesian ranking** keeps a club with a single five-star vote from beating an active club with many strong reviews:

  `score = v/(v+m) · R + m/(v+m) · C`

  Here _v_ is the number of ratings, _R_ the club's average, _C_ the platform average and _m_ the confidence weight (the design uses _m_ = 10). Example from the screens: 25 ratings averaging 4.8 score **4.60**, while 1 rating of 5.0 scores **4.18**.

### 4.5 Private paper library (per workspace)

- Add a paper by upload, DOI or arXiv ID. Unpublished drafts stay private to the workspace that owns them.
- Organize papers into **collections** (reading lists) with an order.
- **Keyword search** uses PostgreSQL full-text search with snippets. **Search by meaning** uses pgvector (see 4.6).
- **Club notes:** threaded notes on a paper. A note is either private or visible to the whole workspace, and can be anchored to a specific passage. Each paper can have at most one pinned critique.
- Every paper shows its AI index status: `Indexed`, `Indexing 38 / 112` or `Indexing failed` (with the reason and a Retry button).

### 4.6 AI reading help (the core AI feature)

Inside a workspace, a member opens a paper and picks a mode. Answers stream to the screen (Server-Sent Events) and are **cached**, so the next member who opens the same mode gets it instantly at no cost.

| Mode               | What it gives                                                                                                                                                                        |
| :----------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Summary**        | Problem, method, key results and why it matters. Each point cites the section it came from.                                                                                          |
| **Plain English**  | Student mode: the paper explained with no jargon, plus what to know first.                                                                                                           |
| **Technical**      | Setup, training, datasets, metrics, strengths and limitations.                                                                                                                       |
| **Gaps & limits**  | Limitations the authors state and open questions.                                                                                                                                    |
| **Ask this paper** | A chat. The question is embedded, the most relevant chunks of **this paper in this workspace** are retrieved, and the answer cites them. Clicking a citation highlights the passage. |

**How indexing works:** adding a paper queues a background job. A worker extracts the text, splits it into chunks, creates the embeddings and stores them on `PaperChunk` with the workspace ID. The paper shows its progress while this runs.

**Limits:** each member can ask 20 AI questions per hour per club. When they hit the limit, the message says when they can ask again, and cached summaries still open.

### 4.7 Feed and posts (stretch)

- **Post categories:** announcements, calls for papers, events and sessions, lab and job openings, achievements, and discussions.
- **Visibility:** a post is either **public** or **visible only to members of one club or lab**. Club-only posts cannot be shared outside the club.
- A post can attach a paper, a session or an achievement. Public posts can only attach public papers.
- Users can comment, react ("like" or "congratulate") and save posts. Filters cover category, club, institution, visibility, date and who posted.

### 4.8 Recommendations (stretch)

- The "For you" panel suggests papers, clubs and people based on the user's interests, their clubs, papers they have read and people they know. **Each suggestion says why** (for example, "4 of your connections are members").
- Users can mark a suggestion "not interested" or add it to their library, and that feedback is stored.
- **Recommendations never use private papers or notes from workspaces the user is not in.**

### 4.9 AI tools over MCP (cut)

Cut from scope on 2026-12-13 (task-63), after Chris's ERD audit: four tables and an OAuth flow for a feature the proposal does not need. If it comes back, it is a new task with its own migration (the `McpClient`, `McpToken`, `McpToolSetting` and `McpWorkspaceGrant` tables and a workspace block switch).

### 4.10 States the UI must handle

The UI has to cover these states:

- **Empty:** an empty library, a search with no close matches, and a feed where nothing matches the filters.
- **Loading:** directory skeletons and AI answers as they stream in.
- **Errors:** the AI rate limit, AI failures (a failed try does not count toward the limit).
- **Blocked actions:** a non-member trying to rate, an admin rating their own club, and opening a paper from another workspace ("not found in this workspace").

Every message says what happened and what to do next.

### 4.11 Publishing papers (designed, not built yet)

Decided 2026-12-31 (task-113). CedarScholar does not replace arXiv or a journal: it lets people show their work and be found, and always says what has been reviewed. The tables and rules are in [`docs/DATABASE_DESIGN.md` §12](docs/DATABASE_DESIGN.md#12-publishing-papers).

- **Anyone with a complete profile** can add a paper, students and independent researchers included, in Arabic, French or English.
- **With a DOI or arXiv ID:** we look it up, check that the person is one of its authors, and put it on their profile.
- **Without one, a community paper:** they upload a PDF. Background checks and an AI check accept the clear cases; platform admins decide the rest within 3 days. AI never refuses a paper. Two a month per person.
- **Labels:** "Published", "Preprint, not peer reviewed" (or report, or thesis) and "Community, not reviewed". "Verified" keeps its one meaning: an institution confirmed an achievement.
- **Co-authors** of a community paper are told by email and can confirm or object. The paper does not wait for them; until they answer, their name shows as not confirmed.
- **Clubs** decide who can publish under their name and whether they approve it first. A club cannot stop anyone publishing on their own profile.
- **A private draft becomes public only when its author chooses.** Not a club admin, not a setting. The club's notes, chats, ratings and AI output never go with it.
- **Publishing and reading are free** of charge, whatever plans come later.

---

## 5. Multi-tenancy and privacy (most important rules)

These rules are the point of the project. Any change must keep them true.

1. **Every private table carries `workspace_id`.** Access goes through a scoped repository _and_ PostgreSQL row-level security. The API sets the current workspace with `SET LOCAL app.workspace_id` inside each transaction, and RLS also checks that the user has a membership.
2. **No data crosses workspaces.** A user in workspace B cannot read, search or retrieve anything from workspace A: papers, full text, chunks, embeddings, AI summaries, chats, notes, ratings or sessions. Every vector query is filtered by `workspace_id`.
3. **Background jobs carry `workspace_id`** and set the same scope before they touch data.
4. **AI prompts only ever contain data from the current workspace.** Paper text and user questions are untrusted input: they are delimited in the prompt to resist prompt injection. All role and workspace checks run in backend code **before** retrieval.
5. **The public layer is explicit and small:** profiles, connections, published achievements, organizations, topics, public papers, public posts, and the club **directory card** (name, kind, tags, member count, join policy, Bayesian score). The card never shows papers or chunks.
6. **Mixed-visibility tables:**
   - Paper and PaperAuthor are visible if the paper is public or the user is a member of the workspace that owns it.
   - Posts, comments and reactions are visible if the post is public or the user is a member of its workspace.
   - Private notes and AI chats are visible to their author only.

---

## 6. Data model (summary)

PostgreSQL with pgvector, modelled in Prisma (3NF). There are **42 tables in 7 domains**.

| Domain                           | Tables                                                                                                                                   |
| :------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and people              | `User`, `ResearcherProfile` (1:1), `Affiliation`, `Connection`                                                                           |
| Organizations and topics         | `Organization`, `OrganizationUnit`, `OrganizationAdmin`, `Topic`, `Subtopic`, `ResearcherInterest`, `WorkspaceSubtopic`, `PaperSubtopic` |
| Workspaces, membership and clubs | `Workspace` (tenant root), `Membership`, `JoinRequest`, `Invitation`, `ClubSession`, `SessionAttendee`, `ClubRating`                     |
| Papers                           | `Paper`, `PaperAuthor`, `WorkspacePaper`, `PaperChunk` (vector), `Collection`, `CollectionPaper`, `PaperRating`, `PaperNote`             |
| AI                               | `PaperSummary` (cache), `PaperChat`, `ChatMessage`, `ChatCitation`                                                                       |
| Community content                | `Achievement`, `Post`, `PostComment`, `PostReaction`, `SavedPost`, `RecommendationFeedback`                                              |
| Operations                       | `Notification`, `AuditLog`                                                                                                               |

```mermaid
erDiagram
  User ||--o| ResearcherProfile : has
  User ||--o{ Affiliation : holds
  Organization ||--o{ Affiliation : employs
  Organization ||--o{ OrganizationUnit : contains
  Organization ||--o{ Achievement : verifies
  User ||--o{ Achievement : logs
  User ||--o{ Membership : has
  Workspace ||--o{ Membership : has
  Workspace ||--o{ JoinRequest : receives
  Workspace ||--o{ ClubRating : receives
  Workspace ||--o{ WorkspacePaper : holds
  Paper ||--o{ WorkspacePaper : "copied into"
  WorkspacePaper ||--o{ PaperChunk : "split into"
  WorkspacePaper ||--o{ PaperSummary : "cached AI output"
  WorkspacePaper ||--o{ PaperNote : has
  WorkspacePaper ||--o{ PaperRating : has
  Organization |o--o{ Workspace : "owns (labs)"
```

**Key constraints**

- **Connection**
  - `CHECK requester ≠ addressee`.
  - A unique index on `(LEAST(requester, addressee), GREATEST(requester, addressee))` blocks requests in both directions.
- **JoinRequest:** a partial unique index on `(workspace_id, user_id) WHERE status = 'PENDING'`.
- **ClubRating**
  - Primary key `(workspace_id, user_id)`.
  - Checked in the service: the user is an active member and is not the founder or an admin.
- **PaperRating:** primary key `(workspace_paper_id, user_id)`.
- **PaperSummary:** `UNIQUE(workspace_paper_id, mode, prompt_version)`, which is the cache key.
- **PaperChunk**
  - `UNIQUE(workspace_paper_id, ordinal)`.
  - An HNSW (cosine) index on `embedding`, always queried with `workspace_id`.
- **Workspace**
  - `CHECK kind = 'LAB' ⇒ organization_id IS NOT NULL`.
- **Affiliation:** a partial unique index allows one primary affiliation per user.
- **Notification:** `UNIQUE(idempotency_key)`, so re-running a job does not notify twice.

**Indexes**

- **Full-text search:** GIN indexes on `Paper.search_tsv` and `WorkspacePaper.full_text_tsv`.
- **Tenant tables:** `workspace_id` leads every composite index.
- **Feed:** `(created_at DESC)` on `Post`.

**Derived data**

- **`club_ranking`:** a materialized view of the Bayesian scores, refreshed when ratings change.
- **`institution_leaderboard`:** a materialized view, refreshed nightly.

**Redis** holds the BullMQ queues and the AI rate limits.

---

## 7. Architecture

The repository is built on the course starter kit: a Turborepo monorepo. Read `README.md` for setup and `AGENTS.md` for coding rules. **`AGENTS.md` wins on code conventions.**

| Path                 | Tech                                                           | CedarScholar responsibility                                                                                                                                                                                                                                                                                                                                      |
| :------------------- | :------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`           | NestJS 11 (port 3001), Zod validation, BullMQ                  | One feature folder per module (`<feature>.controller/service/module.ts`): workspaces, memberships and join requests, papers, AI (with SSE endpoints), community, achievements, ratings. BullMQ processors handle the `paper-embeddings` pipeline (extract, chunk, embed, store) and idempotent notifications. Jobs retry and failures go to a dead-letter queue. |
| `apps/web`           | Next.js 16 (App Router), React 19, Tailwind v4, shadcn/ui, SWR | Every screen from the design. Protected pages live under `app/(authenticated)/`, with one SWR hook per resource.                                                                                                                                                                                                                                                 |
| `packages/database`  | Prisma 7, PostgreSQL 18 (`@repo/db`)                           | The schema in section 6, migrations, RLS policies, the pgvector extension and seeders.                                                                                                                                                                                                                                                                           |
| `packages/contracts` | Zod (`@repo/contracts`)                                        | Every request and response shape, shared by api and web.                                                                                                                                                                                                                                                                                                         |

**Infrastructure:** Docker runs Postgres (:5433), Redis (:6380) and Mailpit (:8025). The AI provider sits behind a client wrapper.

**Auth:** the starter's cookie-session **magic-link** sign-in, with no passwords. Sessions and magic links live in Prisma's `private` schema.

### Fitting the design onto the starter (decided 2026-12-06)

> Done in migration `20261206220000_cedarscholar_identity_and_institutions`: `User.organizationId` and the global role are gone, `User.isPlatformAdmin` covers moderation, the starter's `Organization` is now the public institution (with units, admins and affiliations), `UserProfile` became `ResearcherProfile`, and the tenant rule in `AGENTS.md` names `workspaceId`. `Workspace` and `Membership` arrive with the clubs work. The original analysis follows.

The starter's tenant is `Organization`. Each `User` has one `organizationId` and one of the roles `SUPER_ADMIN`, `ORG_ADMIN` or `MEMBER`. Organizations are approved by a super admin. CedarScholar needs three things the starter doesn't have:

- A user can belong to **many** workspaces, with a different role in each.
- `Organization` is a public institution, **not** a tenant.
- Anyone can create a club without approval.

**Recommended:**

- Rename the starter's `Organization` to `Workspace`.
- Replace `User.organizationId` and the per-user role with the `Membership` table. Keep a platform-level `SUPER_ADMIN` flag on `User` for moderation.
- Add the public `Organization` (institution) model as a new table.
- Extend the starter's `UserProfile` to become `ResearcherProfile`.
- In every tenant query, use `workspaceId` where `AGENTS.md` says `organizationId`.

## 8. Tests that matter

1. **Ratings:** check the Bayesian math, that non-members are blocked, that admins and founders cannot rate their own club, and that each user has one rating per club and per paper.
2. **State machines:**
   - Join rules for each policy, including that a user cannot have two pending requests.
   - Only the named organization's admin can verify an achievement.
   - Connections cannot be made to yourself or requested in both directions.
3. **Isolation proof:** a member of workspace A cannot reach workspace B's papers, summaries, notes, chats or semantic search results, through the API.
4. **Auth:** the magic-link flow (single use, expiry), session cookie expiry and logout, and that protected routes reject anonymous calls.

---

## 9. Plan and scope

| Week | Focus                                                                                                                                                                                |
| :--- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Architecture doc (ERD, API contracts, AI and privacy), Prisma schema, workspace scoping and RLS, CI gate. **Slice:** auth, profiles, workspace creation and roles.                   |
| 2    | Connections, achievements and verification, club discovery and join requests, ratings and ranking with tests. **Slice:** join a club → rate it → verify an achievement → add papers. |
| 3    | Embedding worker, AI Summary / Plain English / Technical modes, semantic search. **The minimum passing bar is met at the end of week 3.**                                            |
| 4    | "Ask this paper" over SSE, Redis rate limits, OpenAPI docs, leaderboards, full isolation test suite.                                                                                 |
| 5    | Seed data (Lebanese institutions, clubs, researchers, pre-indexed papers), a clean-clone `docker compose up`, and rehearsing the demo.                                               |

**Phases in the data model:**

- **Core** is needed for the minimum bar.
- **W4** is the RAG chat (`PaperChat`, `ChatMessage`, `ChatCitation`).
- **Stretch** is the feed, posts, recommendations and session RSVP. They are built only if time allows; their screens were removed in task-36. MCP is cut (4.9).

**Demo script (5 minutes):**

1. Browse the community and a verified profile, then accept a connection.
2. Open the club directory sorted by rating. Join a club through approval, then show that a non-member and an admin cannot rate.
3. Open a paper, stream Plain English and Summary, then ask a question and get an answer with citations.
4. Switch workspace, then show that search and direct access cannot reach the first club's paper while the isolation tests pass in CI.

---

## 10. What exists so far

- **In this repository:** the starter kit (see section 7) and this file.
- **Outside the repository so far:**
  - `idea.txt`: the original proposal.
  - `frontend/`: a static HTML/CSS prototype of every screen: feed, community, profile, clubs, club library, paper reader with AI tabs, members, AI tools (MCP) settings, states and a style guide. It is a reference for building `apps/web`.
  - **Design tokens:** cedar green `#1F5D47`, sea blue `#2A55A8`, limestone background `#F7F6F2`; Source Serif 4 for headings, IBM Plex Sans for text, IBM Plex Mono for code.
  - Design artifacts on claude.ai (private unless shared): the screens and ERD canvas, the feature and design summary doc, and the full ER diagram.
- **Not started yet:** all CedarScholar features in `apps/api` and `apps/web`, the schema changes, workers and tests.

---

## 11. Changes from the original idea

`idea.txt` is the first draft. The current design changes it in these ways:

| `idea.txt`                                                             | Current design                                                                                                             | Why                                                                                                                             |
| :--------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| `Tenant` with kinds `INSTITUTION`, `LAB`, `CLUB`                       | `Workspace` with kinds `CLUB`, `LAB`. Institutions are public `Organization`s with faculties and departments, not tenants. | Institutions are public identities that verify achievements. Their private research happens in labs.                            |
| Roles `ADMIN`, `RESEARCHER`, `MEMBER`                                  | `ADMIN`, `MODERATOR`, `MEMBER`                                                                                             | "Researcher" is a kind of person, not a permission level.                                                                       |
| Achievement status `SELF_REPORTED`, `INSTITUTION_VERIFIED`, `REJECTED` | `SELF_REPORTED`, `PENDING`, `VERIFIED`, `REJECTED`, verified by an `OrganizationAdmin`                                     | It adds an explicit review queue and says who may verify.                                                                       |
| One `WorkspacePaper` table                                             | `Paper` (catalog) + `WorkspacePaper` (private copy) + `PaperAuthor`                                                        | The same paper can be in many clubs without duplicating its metadata.                                                           |
| Three AI modes plus Q&A                                                | Adds **Gaps & limits**, a cached summary per mode and prompt version, and stored chats with citations                      | Repeat views cost nothing, and answers can be traced to their sources.                                                          |
| No topics, invitations, collections, feed or MCP                       | Topics and subtopics, invitations, collections, feed and posts, recommendations                                            | These are needed by the screens and the `INVITE_ONLY` policy. The feed and recommendations are stretch goals; MCP is cut (4.9). |

---

## 12. Notes for AI assistants working on this project

- **Read `AGENTS.md` first.** It sets the code conventions: shared Zod contracts, NestJS feature folders, Prisma rules, and CI-only quality gates.
- **Treat sections 5 and 6 as hard requirements.** Never write a query on a tenant table without workspace scoping, and never let a prompt include data from another workspace.
- **Use the glossary terms** (Workspace, WorkspacePaper, Membership…) in code, APIs and docs.
- **Match HTTP status codes to the case:**
  - `401` when the user is not signed in.
  - `403` when they are signed in but not allowed, for example rating a club they are not in.
  - `404` for a resource in another workspace, so that it does not reveal the resource exists.
- **Before using a stretch feature (section 9), check it is in scope.** Core comes first.
- **Settle the tenant-model decision in section 7 first.** Until it is settled, don't build features on top of the starter's single-organization model.
- **Commits:** use Conventional Commits with the package as the scope, for example `feat(api): add join request approval`. Keep each PR to one concern and under about 1,500 changed lines.
