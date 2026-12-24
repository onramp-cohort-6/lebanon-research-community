---
id: TASK-90
title: Drop the Screenshots section from the PR template
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-24T09:44:42Z'
updated_date: '2026-12-24T09:45:01Z'
field_updated_at:
  status: '2026-12-24T09:45:01.537Z'
  assignee: '2026-12-24T09:45:01.537Z'
  content: '2026-12-24T09:45:01.537Z'
labels:
  - process
milestone: Sprint 3
dependencies: []
ordinal: 85000
workflow_history:
  - at: '2026-12-24T09:44:45Z'
    status: To Do
  - at: '2026-12-24T09:45:01Z'
    from: To Do
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The team decided not to attach screenshots to PRs, so the template's Screenshots section only leaves an empty heading or a placeholder in every PR.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The PR template has Description, Link to issue or ticket and Steps to QA only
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
