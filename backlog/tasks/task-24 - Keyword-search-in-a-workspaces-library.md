---
id: TASK-24
title: Keyword search in a workspace's library
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:51:59Z'
updated_date: '2026-12-22T17:39:16Z'
labels:
  - backend
  - frontend
milestone: m-2
dependencies:
  - TASK-17
priority: medium
type: feature
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.5: PostgreSQL full-text search with snippets.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Search within one workspace, with highlighted snippets
- [ ] #2 Scoped by workspaceId (test)
- [ ] #3 A keyword search box on the library page (the screens have none yet)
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
