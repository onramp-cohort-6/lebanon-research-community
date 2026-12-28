---
id: doc-2
title: Sprint plan
type: specification
created_date: '2026-12-07T11:52:45Z'
---

# Sprint plan: Dec 7 to Jan 8

## The finish line

- **Deadline:** the end of the bootcamp (Moustafa, Nov 30; the exact day is to come). The course calendar's last sessions are Thu Jan 7 and Fri Jan 8, so we plan to **submit by Fri Jan 8**, with the **code frozen on Wed Jan 6** in the evening (fixes only after that).
- **What we're graded on:** the guide's minimum passing bar (17 items, mapped to tasks below), then the rubric: code quality 20%, backend and data 20%, architecture 15%, frontend 10%, AI 10%, testing and CI 10%, Git discipline 10%, demo 5%. Each person's grade moves with their GitHub contributions and the peer reflections.
- **What we demo:** the 5-minute script in PROJECT_CONTEXT.md section 9. Every sprint moves one part of it from mock to real.

## Where we start (Dec 7)

- **Done:** the starter fitted to our design (identity, institutions, sign-up, file uploads), the whole frontend on a mock API, the shared contracts for most resources, Docker with pgvector's image, CI with e2e.
- **Not started:** the tenant (Workspace, Membership), every feature endpoint, embeddings and AI, the isolation tests.
- **To fix:** PRs #1 to #4 were merged without a teammate's approval. From the next PR on, every PR gets one (task-1).

## The sprints

| Sprint | Dates | Sessions | Goal: done means |
| :-- | :-- | :-- | :-- |
| **1 Foundation** | Mon Dec 7 to Sun Dec 13 | Dec 7, 9, 10, 11 | The tenant exists and is enforced: workspaces and memberships, one central scope, the first isolation test green in CI. AI provider and pgvector on. Main protected, descoping asked. |
| **2 Clubs and library** | Mon Dec 14 to Sun Dec 20 | Dec 14, 16, 17 | Slice 1 end to end: create a club and run it (join, invite, settings), rate it, verify an achievement, add papers to its library. Profiles and connections real. |
| **3 AI reading** | Mon Dec 21 to Sun Dec 27 | none (Dec 25 off) | Slice 2: a paper added to a club is indexed per workspace, read with the four AI modes and found by meaning from the club's library page. **The minimum passing bar is met.** |
| **4 Ask the paper** | Mon Dec 28 to Sun Jan 3 | Dec 28, 30 | Ask this paper with citations, AI rate limits, the full isolation suite, realistic seed data, notifications, the public paper catalog and reading lists, rate limits and safe errors on every route. |
| **5 Ship** | Mon Jan 4 to Fri Jan 8 | Jan 4, 7, 8 | A clean clone runs from the README, docs match the code, mocks gone, demo rehearsed, submitted. |

**Sprint 1 is small on purpose:** Phase 2 is due Fri Dec 11 for all three of us. It holds only what everything else waits on, plus the rules. Anyone with spare hours takes a ready Sprint 2 task: connections (task-11) and the auth tests (task-19) don't depend on the tenant work, achievements (task-12) needs only the Workspace table (task-3), and profiles (task-10) follow achievements.

**Sprint 3 falls in the holiday week** with no sessions. It is the riskiest sprint, which is why the pass bar is planned there and not in Sprint 5: if it slips, Sprint 4 still has room.

## The critical path

Most of the board waits on one chain:

**task-3** Workspace and Membership → **task-4** central scope → **task-17** club library → **task-20** embedding worker → **task-21** / **task-22** search and AI modes → **task-27** Ask this paper

Rules for it: whoever has the most hours this week takes task-3 first; a PR on the chain gets reviewed the same day; task-7 (AI provider) starts once task-3 lands and runs in parallel with task-4 and task-17, so task-20 never waits for it.

## Minimum passing bar: where each item is covered

| # | Pass-bar item (guide) | Covered by |
| :-- | :-- | :-- |
| 1 | Submitted by the deadline, present at demo day | task-40, task-39 |
| 2 | Runs locally from a clean clone | task-37 |
| 3 | Multi-tenancy, enforced isolation, a test proving it | task-3, task-4, task-5, task-23, task-26 |
| 4 | Auth with at least two roles | auth on main; workspace roles in task-4; task-19 |
| 5 | A meaningful AI feature reachable from the UI | task-22, task-27 |
| 6 | pgvector, embeddings scoped per tenant | task-7, task-20, task-21 |
| 7 | PostgreSQL with a proper Prisma schema | task-3, task-12, task-17 and every feature task |
| 8 | Architecture document | task-8, task-9, task-38 |
| 9 | A unit test for real business logic | task-16 (ranking), task-13 (join rules), task-12 (verification) |
| 10 | ESLint and Prettier passing | in CI already |
| 11 | CI on every PR | in CI already |
| 12 | Docker Compose brings up the environment | on main already; checked in task-37 |
| 13 | Every PR approved by a teammate | task-1 and How we work (not yet true for PRs #1 to #4) |
| 14 | PR template used | How we work |
| 15 | `.env.example` complete | task-37, and task-7 for the AI key |
| 16 | No secrets in the history | task-37 |
| 17 | Peer reflections | task-40 |

## Scope

- **Core** (needed for the bar and the demo): Sprints 1 to 4.
- **Stretch** (taken only when no Core task is ready): feed and posts, recommendations, session RSVP, nested units and unit admins, links between organizations, labs created by organization admins, AI on public papers, the AI extras in the screens, retention jobs, deployment, OpenAPI. MCP is cut (task-63, after Chris's ERD audit). The screens already show some of these, so task-2 asks Moustafa to approve descoping them now, while he has offered.

## Coverage check (Dec 7)

Before the first sprint we checked that the board covers the whole product, in two passes.

**Pass 1, the screens.** Every page under `apps/web/app` and all 55 routes the mock API serves (`apps/web/lib/mock-api`). Each route now has a task, Core or Stretch:

| Mocked routes | Task |
| :-- | :-- |
| `/workspaces/mine`, `/clubs`, `/clubs/:slug` | task-6 |
| `/clubs/:slug/join`, `/workspaces/:wid/join-requests/:rid`, `/workspaces/:wid/members` | task-13, task-15 |
| `/clubs/:slug/rating` | task-16 |
| `/researchers`, `/researchers/:id`, `/researchers/:id/connection` | task-10, task-11 |
| `/achievements`, `/achievements/mine`, `/achievements/verification-queue`, `/achievements/:id/review` | task-12 |
| `/me/reading` | task-18 |
| `/workspaces/:wid/papers` (list, add) | task-17 |
| `/workspaces/:wid/papers/:pid/text`, `.../reindex` | task-20 |
| `/workspaces/:wid/papers/:pid/ai/:mode` | task-22 |
| `/topics` | task-25 |
| `/workspaces/:wid/papers/:pid/ask` | task-27 |
| `/workspaces/:wid/ai/usage` | task-28 |
| `/workspaces/:wid/sessions`, `/me/sessions` | task-32 |
| `/me/collections` (four routes), `/papers/:id/collections` | task-33, task-50 |
| `/papers`, `/papers/:id` | task-50 |
| `/posts` (nine routes), `/me/saved-posts` | Stretch: task-41 |
| `/me/recommendations` | Stretch: task-42 |
| `/ai/post-assist`, `/ai/post-tags`, `/me/digest`, `/me/collaborators`, `/me/achievements/extract`, `/papers/:id/ai/terms`, `/workspaces/:wid/ask`, `/workspaces/:wid/sessions/:sid/prep` | Stretch: task-46 |
| `/me/notifications`, `/me/notifications/read` | task-52 |
| `/papers/:id/ai/:mode`, `/papers/semantic-search` | Stretch: task-107, task-53 |

What the screens lack, so a task builds it: a create-club form (task-6), an invite form and an accept page (task-14), club settings (task-49), a keyword search box and a search by meaning box in a club's library (task-24, task-21; the only search by meaning box today is on the public Papers page), the institution leaderboard (task-35). From the guide, not the screens: an API-wide rate limit and a safe error handler (task-51).

**Pass 2, the documents.** `PROJECT_CONTEXT.md`, the Decision Log in `ARCHITECTURE.md`, `docs/DATABASE_DESIGN.md` (all 52 tables, §1 to §11), `docs/schema-review.md`, `docs/screenshots/README.md` and the code's TODOs. Every table now has a task, and every design point a task's criteria or description names:

| From | What it adds | Task |
| :-- | :-- | :-- |
| Spec §6, §7; schema review (week 4) | Notifications are Core, with an idempotency key | task-52 (moved from Stretch) |
| Spec §3, §5, §6 | Only moderators and admins manage papers; a lab needs an organization; no personal workspace (task-63); RLS checks membership; the isolation suite also covers ratings and sessions | task-17, task-3, task-26, task-23 |
| Schema review §1 | RLS does nothing while the app connects as the table owner: a `cedar_app` role, `FORCE ROW LEVEL SECURITY`, tests run as that role; one `forWorkspace` Prisma extension | task-26, task-4 |
| Schema review §3, §5 to §10 | `workspaceId` on derived tables; Connection pair columns; ranking counters; exact search for one paper; the embedding model picked in week 1; one model call when ten members open a new paper; DOI and arXiv dedupe | task-4, task-11, task-16, task-27, task-7, task-22, task-17 |
| Database design §1, §2, §4 | `AiRun` on every model call; `AuditLog` on every verification decision; the queue oldest first with who decided; the club's monthly AI quota | task-7, task-12, task-28 |
| Database design §5, screenshots | The `/privacy` page's promises match the code, signed off by all three | task-38 |
| Database design §8 | Unit endpoints and the unit admin rule; links between organizations | task-45, task-60 |
| Database design §9 | The MCP plan, split by its build order: sign-in and settings page, workspace grants and the admin block, the other tools, `manage_library` | cut 2026-12-13 (task-63): task-43, task-56, task-57, task-58 archived |
| Database design §10 | Keyset pagination and EXPLAIN plans for new indexes (How we work); feed query and CHECK constraints; retention jobs | doc-1, task-41, task-61 |
| Database design §11 | A paper's PDF is readable only by its workspace's members; post attachments | task-17, task-109 |
| Decision Log | Reading lists are personal with one default; the verification queue's history | task-33, task-12 |
| The code | The console approves institution requests, but nothing sends one and approval names no admin | task-55 |
| The code (TODO) | A real email provider in production | task-47 |

**Where the documents disagree, and what we follow:**

- Reading lists: `schema-review.md` §3 gives `CollectionPaper` a `workspaceId`, but the Decision Log (Dec 5) makes reading lists personal, per user. The Decision Log is the later, accepted decision: task-33 follows it.
- Moving a unit: `DATABASE_DESIGN.md` §8 lets an admin move a unit; the review behind task-8 drops the move (two moves at once can make a loop). task-8 removes it from the doc.
- OpenAPI docs: the spec plans them for week 4; the board keeps them in Stretch, because the API contract in `ARCHITECTURE.md` already covers the guide. task-2 names them in the descoping message.

These checks match screens, routes, tables and design points to tasks. They don't prove each screen behaves as the spec says: that is each task's acceptance criteria, checked in its PR. Anything found later becomes a new task.

## Risks

| Risk | What we do |
| :-- | :-- |
| The tenant work (task-3, task-4) blocks most of the board | Taken first, kept small, reviewed the same day |
| Phase 2 takes most of this week | Sprint 1 holds only the foundation and the rules |
| The holiday week (Sprint 3) has no sessions | Thursday check-in still happens; the pass bar is planned early enough to slip a week |
| The screens show features we won't build | Descope early (task-2), remove their screens (task-36) |
| Unreviewed merges again | Protected main (task-1), reviews within 24 hours |
| AI cost (each team pays its own) | Summaries cached per paper and mode, a spend cap, the fake provider in tests |
| One person ends up in one area | The spread rule in How we work: everyone authors and reviews in all four areas |
