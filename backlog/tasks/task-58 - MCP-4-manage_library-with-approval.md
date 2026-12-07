---
id: TASK-58
title: 'MCP 4: manage_library with approval'
status: To Do
assignee: []
created_date: '2026-12-07T12:53:48Z'
updated_date: '2026-12-07T13:19:45Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-57
priority: low
type: feature
ordinal: 58000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 9, build order step 4: the only tool that writes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 manage_library adds or removes papers in a workspace library or a reading list
- [ ] #2 Off by default; the user can require approval on the site before each change (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
