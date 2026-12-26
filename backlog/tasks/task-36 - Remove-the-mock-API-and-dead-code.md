---
id: TASK-36
title: Remove the mock API and dead code
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:52:17Z'
updated_date: '2026-12-24T17:41:04Z'
labels:
  - frontend
  - infra
milestone: m-4
dependencies: []
priority: high
type: chore
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (software quality): no dead code, commented-out blocks or leftover debug logs in the final submission. By now every Core screen runs on the real API.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Screens of descoped features are removed
- [x] #2 No console.log and no commented-out blocks
- [ ] #3 apps/web/lib/mock-api is deleted and NEXT_PUBLIC_API_MOCKS is gone everywhere (git grep finds nothing: today it is in .env.example, the Dockerfile, docker-compose.yml, turbo.json, lib/api.ts and the docs)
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
