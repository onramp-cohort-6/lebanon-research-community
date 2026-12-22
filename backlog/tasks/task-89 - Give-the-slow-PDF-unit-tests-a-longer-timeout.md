---
id: TASK-89
title: Give the slow PDF unit tests a longer timeout
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-22T20:07:38Z'
updated_date: '2026-12-22T20:08:06Z'
field_updated_at:
  status: '2026-12-22T20:08:06.748Z'
  assignee: '2026-12-22T20:08:06.748Z'
labels:
  - testing
milestone: Sprint 3
dependencies: []
ordinal: 80000
workflow_history:
  - at: '2026-12-22T20:07:40Z'
    status: To Do
  - at: '2026-12-22T20:08:06Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Three unit tests from task-20 (src/papers/indexing/pdf-text.spec.ts and paper-index.service.spec.ts) parse real PDFs and hit Jest's 5 s default timeout when the whole unit suite runs in parallel, so full local runs fail although the code is fine. They pass when run alone, and CI's unit job passes.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The PDF-parsing tests have a timeout that fits a loaded machine, set once per file, not raised for the whole suite
- [ ] #2 A full local unit run passes three times in a row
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
