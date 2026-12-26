---
id: doc-1
title: How we work
type: guide
created_date: '2026-12-07T11:52:44Z'
---

# How we work

One board, one-week sprints, and anyone takes any task. Nobody is assigned work in advance: each of us pulls the next ready task when we have time.

## The board

- Every task is a Markdown file in `backlog/tasks/`, managed with [Backlog.md](https://github.com/MrLesk/Backlog.md). The files read fine on GitHub; the tool adds a board.
- See the board: `npx backlog.md board` (terminal) or `npx backlog.md browser` (web, port 6420). The CLI is pinned in the root `package.json` (`backlog.md` 1.57.4), so `npx` runs that version from `node_modules` after `npm install`. A global install should match it: `npm i -g backlog.md@1.57.4`, then `backlog board`.
- Upgrade the CLI on purpose, in its own PR: change the version in `package.json`, run `npx backlog.md task list --plain` and `npx backlog.md board`, and check `git status` shows no change to `AGENTS.md` or the task files. 2.0.0 rewrites `AGENTS.md` and adds fields to every task it touches.
- Each sprint is a milestone: Sprint 1 to Sprint 5, plus Stretch. Dates and goals: [Sprint plan](doc-2%20-%20Sprint-plan.md).
- Labels name the area: `frontend`, `backend`, `infra`, `ai`, `docs`, `testing`.
- Statuses: To Do, In Progress, Done.

## Taking a task

1. List what is ready in this sprint: `backlog task list --ready -m "Sprint 1"` (or the Ready filter in the browser). Ready means everything the task depends on is done. Take the highest priority one.
2. **Check the board first** (`git fetch`, then `backlog board` or the browser): the board reads every active branch, so a task someone claimed on their branch shows there as In Progress with their name. `task list` reads only your own branch and won't show it.
3. **Pull the latest main, then branch from it**, named after the task: `git switch main && git pull`, then `git switch -c feat/task-6-workspaces-api` (or `fix/task-21-...`, `chore/...`, `docs/...`, `test/...`). See "Always on the latest main" below for why.
4. On that branch, claim it: `backlog task edit task-6 -s "In Progress" -a @yourname`. Commit, push, and **open a draft PR straight away**. The claim now shows on everyone's board without anyone touching main.
5. **One task in progress per person.** A second one only while the first is waiting for review.
6. Nothing ready in the current sprint? Take a ready task from the next sprint. Stretch only when no Core task (Sprint 1 to 5) is ready.

## Always on the latest main

**Why:** three of us change the same code at the same time. If you start from, or keep working on, an old copy of `main`, you build on code that has already changed: your work clashes with what a teammate merged, the conflicts pile up, and a PR that was green on the old `main` can break the new one. Starting from the latest `main` and keeping up with it keeps those clashes small, found early, and fixed by the person who knows the change.

1. **Before you start a task:** `git switch main && git pull`, then create your branch.
2. **When `main` moves while you work** (a teammate's PR merged): bring it into your branch the same day: `git switch main && git pull && git switch <your-branch> && git merge main`.
3. **Before you ask for review:** do step 2 once more and push. A PR behind `main` fails the "up-to-date-with-main" check, and its message gives these same commands.

## What the repo checks, and what it can't

The rules are checked by the repo wherever that is possible, so mistakes are caught before they reach `main` instead of relying on anyone's memory. We check only what is graded (the guide's pass bar and rubric) or what keeps `main` safe; nothing else, so the checks never slow us down for no reason.

**Checked on every PR** (`.github/workflows/ci.yml` and `.github/workflows/pr-rules.yml`):

| Rule | Why |
| :-- | :-- |
| The branch contains the latest `main` | Nobody builds on, or merges, an old version of the code |
| The PR template names its task (`task-6`) | Pass-bar item 14: the PR template used consistently |
| The PR title is a Conventional Commit (`feat(api): ...`) | Git discipline (10%): commit quality |
| No secrets anywhere in the history (gitleaks) | Pass-bar item 16; a leaked key stays in the history even after the file is fixed |
| No `console.log` in `apps/api/src` (lint) | The guide grades "no leftover debug logs"; the server logs through NestJS's `Logger` |
| Lint, types, unit tests, format, build, quick start, e2e | Pass-bar items 2, 9, 10, 11; Testing and CI (10%) |
| The migrations build exactly what `schema.prisma` describes | A schema change merged without its migration breaks everyone's database |
| The api and web Docker images build | Pass-bar item 12; nothing else in CI builds them |
| High-severity advisories in production dependencies (**a warning, it never blocks**) | Security is graded, but today's are inside Prisma, which has no fixed release yet |
| `ci-passed`: every `CI` job above succeeded | One check to look at, and the only `CI` job a ruleset needs |
| A PR that changes only task files and docs (`backlog/`, `docs/`, `.agents/`, `.claude/`, Markdown except the root `README.md`) runs only the format check and the PR rules; `ci-passed` accepts the skipped jobs only for such a PR | They cannot break the code, and the full CI takes about 10 minutes of runners per push |

**Needs a repo admin (optional, task-1).** None of us is an admin of this repo (only the instructor is), so GitHub does not block a red or unreviewed merge: **the merge rule below is ours to keep.** If an admin ever switches protection on, these are the settings, in Settings → Rules → Rulesets, a ruleset on `main` with:

- Restrict deletions, block force pushes
- Require a pull request before merging: 1 approval, dismiss stale approvals when new commits are pushed, approval of the most recent push by someone other than its author
- Require status checks to pass: `ci-passed` (it covers every `CI` job) and the three jobs of `PR rules`, with "Require branches to be up to date before merging" on
- No bypass list, so the rules hold for everyone

**Only the three of us can keep these** (no tool can check them):

- **Never merge a PR that is red, or that a teammate other than its author has not approved.** The checks show the mistake; this rule is what stops it reaching `main` (pass-bar item 13). The author does not merge their own unapproved PR, and nobody pushes to `main` directly.
- Review within 24 hours, and take turns reviewing
- One task in progress per person
- Each of us authors and reviews in all four areas: frontend, backend, infrastructure, AI
- A review checks the task's criteria and the Definition of Done, not only the code style
- One concern per PR, under about 1,500 changed lines (a guideline: a large migration may need more)

## Finishing a task

In the same PR:

1. Tick the acceptance criteria and the Definition of Done in the task file (`backlog task edit task-6 --check-ac 1`, or edit the file).
2. Set the status to Done. A Done task with an open PR is waiting for review; it counts once the PR is merged.
3. Fill the PR template; put the task ID in "Link to issue or ticket". Mark the PR ready for review.

## Reviews

- **Every PR is approved by a teammate before it merges.** No direct pushes to main (pass-bar item 13; Git discipline is 10% of the grade).
- **Review within 24 hours**, so nobody sits blocked. A review checks the task's acceptance criteria and the Definition of Done, not only the code style.
- **Take turns.** If you reviewed someone's last PR, let the third person take their next one. Each of us reviews regularly: reviews count in the individual grade.

## Spread across the areas

The guide grades each of us on contributing "across frontend, backend, infrastructure and AI work, both as author and reviewer". So over the project, **each of us authors at least one task in each of those four areas** and reviews in each. When choosing between two ready tasks, pick the area you have done least.

## Definition of Done (every task carries it)

- CI green on the PR: lint, types, unit, format, build, e2e
- Tests cover the business logic the task adds
- Every query on a tenant table filters by `workspaceId` (AGENTS.md)
- Request and response shapes live in `packages/contracts`
- The mock routes the task replaces are deleted from `apps/web/lib/mock-api`
- New endpoints are listed in the API contract in `ARCHITECTURE.md`
- PR template filled, the task linked, under about 1,500 changed lines
- Approved by a teammate before merge

Docs and setup tasks carry a shorter list.

**How the mock layer goes away:** each feature task deletes the mock routes for the screens it makes real. The mock layer shrinks with every PR, and the last bit goes in Sprint 5 (task-36).

**The design documents are part of every task.** A task's criteria name the main points, but the full design lives in `docs/DATABASE_DESIGN.md` (tables, constraints, endpoints, the MCP and unit plans), `docs/schema-review.md` (the week-1 decisions) and the Decision Log in `ARCHITECTURE.md`. Read the sections your task touches before you start. Two rules from `DATABASE_DESIGN.md` §10 apply to every PR: a list that grows pages with a `(created_at, id)` cursor, never `OFFSET`; and a new index ships with its `EXPLAIN (ANALYZE, BUFFERS)` plan, before and after, in the PR.

## The week

| When | What | How long |
| :-- | :-- | :-- |
| Monday, around the session | **Planning.** The sprint goal, who starts on what, what rolls over from last week. | 15 min |
| Thursday | **Check-in** in #cohort-6-group-2, one message each: done, next, blocked. | 2 min |
| Sunday | **Review.** What merged against the goal, and one thing to change next week. | 10 min |

## Scope: the date is fixed, the scope flexes

Core comes first. If a sprint runs short, we cut or move scope, never the submission date. Stretch tasks stay in the Stretch milestone. Anything not built by Mon Jan 4 is descoped with Moustafa's approval, and its screens come out (task-2, task-36).

## Branching and commits

- No direct pushes to `main`: changes land only through a PR that is green and approved by a teammate other than its author. A team rule, since GitHub does not enforce it here (see "What the repo checks, and what it can't").
- Short-lived branches from `main`, one task each: `feat/`, `fix/`, `chore/`, `docs/`, `test/`, then `task-<n>-<short-name>`.
- Conventional Commits with the package as scope, as PROJECT_CONTEXT.md section 12 says: `feat(api): add join request approval`.
- One concern per PR, under about 1,500 changed lines. A bigger task is split into two PRs.
- Behind main before review? Merge main into your branch and make sure CI is green again.

## Why this way

- One-week sprints with a goal each, a short planning and review: the [Scrum Guide](https://scrumguides.org/scrum-guide.html) (Schwaber and Sutherland, 2020), cut down for a team of three.
- Pulling work and one task in progress per person: Kanban's pull system and work-in-progress limits (David Anderson, *Kanban*, 2010).
- A fixed date with flexible scope, and finishing one slice end to end before starting the next: *Shape Up* (Ryan Singer, Basecamp, 2019).
- Small, independent tasks with testable acceptance criteria: the INVEST checklist (Bill Wake, 2003).
