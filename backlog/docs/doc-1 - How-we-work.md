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
- See the board: `npx backlog.md board` (terminal) or `npx backlog.md browser` (web, port 6420). Or install it once: `npm i -g backlog.md`, then `backlog board`.
- Each sprint is a milestone: Sprint 1 to Sprint 5, plus Stretch. Dates and goals: [Sprint plan](doc-2%20-%20Sprint-plan.md).
- Labels name the area: `frontend`, `backend`, `infra`, `ai`, `docs`, `testing`.
- Statuses: To Do, In Progress, Done.

## Taking a task

1. List what is ready in this sprint: `backlog task list --ready -m "Sprint 1"` (or the Ready filter in the browser). Ready means everything the task depends on is done. Take the highest priority one.
2. **Check the board first** (`git fetch`, then `backlog board` or the browser): the board reads every active branch, so a task someone claimed on their branch shows there as In Progress with their name. `task list` reads only your own branch and won't show it.
3. Branch from main, named after the task: `feat/task-6-workspaces-api`, `fix/task-21-...`, `chore/...`, `docs/...`, `test/...`.
4. On that branch, claim it: `backlog task edit task-6 -s "In Progress" -a @yourname`. Commit, push, and **open a draft PR straight away**. The claim now shows on everyone's board without anyone touching main.
5. **One task in progress per person.** A second one only while the first is waiting for review.
6. Nothing ready in the current sprint? Take a ready task from the next sprint. Stretch only when the whole current sprint is done or taken.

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
- PR template filled, the task linked, under about 400 changed lines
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

- `main` is protected: changes land only through a PR with one approval and green CI.
- Short-lived branches from `main`, one task each: `feat/`, `fix/`, `chore/`, `docs/`, `test/`, then `task-<n>-<short-name>`.
- Conventional Commits with the package as scope, as PROJECT_CONTEXT.md section 12 says: `feat(api): add join request approval`.
- One concern per PR, under about 400 changed lines. A bigger task is split into two PRs.
- Behind main before review? Merge main into your branch and make sure CI is green again.

## Why this way

- One-week sprints with a goal each, a short planning and review: the [Scrum Guide](https://scrumguides.org/scrum-guide.html) (Schwaber and Sutherland, 2020), cut down for a team of three.
- Pulling work and one task in progress per person: Kanban's pull system and work-in-progress limits (David Anderson, *Kanban*, 2010).
- A fixed date with flexible scope, and finishing one slice end to end before starting the next: *Shape Up* (Ryan Singer, Basecamp, 2019).
- Small, independent tasks with testable acceptance criteria: the INVEST checklist (Bill Wake, 2003).
