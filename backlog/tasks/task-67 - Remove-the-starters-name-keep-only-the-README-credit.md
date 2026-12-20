---
id: TASK-67
title: Remove the starter's name, keep only the README credit
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-18T16:28:52Z'
labels:
  - infra
milestone: m-1
dependencies: []
ordinal: 65000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Compose project, database and root package are named cedarscholar
- [x] #2 The starter's name appears only in the README's credit to Chris's bootcamp starter
- [x] #3 ARCHITECTURE.md Decision Log records the rename
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
