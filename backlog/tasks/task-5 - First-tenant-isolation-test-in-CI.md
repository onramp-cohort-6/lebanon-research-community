---
id: TASK-5
title: First tenant isolation test, in CI
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:51:34Z'
updated_date: '2026-12-18T18:02:01Z'
labels:
  - testing
  - backend
milestone: m-0
dependencies:
  - TASK-4
priority: high
type: feature
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pass-bar item 3: multi-tenancy with at least one test proving it. Written the day task-4 lands, so every later PR keeps it green.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 e2e test: a member of workspace A asks for a resource of workspace B and gets 404
- [ ] #2 A list endpoint called by A never returns B's rows
- [ ] #3 Runs in the CI e2e job
- [ ] #4 The test hits a workspace-scoped route; if none exists yet, it adds GET /workspaces/:workspaceId (the workspace summary) behind the scope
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
