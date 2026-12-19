---
id: TASK-26
title: Row-level security as a second lock
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:02Z'
updated_date: '2026-12-19T19:17:03Z'
labels:
  - backend
milestone: m-2
dependencies:
  - TASK-4
priority: medium
type: feature
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md section 5, rule 1: the scoped repository and PostgreSQL row-level security. The API sets SET LOCAL app.workspace_id inside each transaction. The raw SQL is appended to the generated migration (AGENTS.md) and needs a reviewer's approval.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 RLS policies on every tenant table
- [ ] #2 A query without the workspace set returns nothing (test)
- [ ] #3 npx prisma migrate diff prints an empty migration afterwards
- [ ] #4 The API and workers connect as a non-owner role (cedar_app) and migrations keep the owner; FORCE ROW LEVEL SECURITY on tenant tables, because the owner bypasses every policy (docs/schema-review.md section 1)
- [ ] #5 Policies also check that the user has a membership (PROJECT_CONTEXT.md section 5, rule 1)
- [ ] #6 The isolation suite runs as cedar_app, never as postgres
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
