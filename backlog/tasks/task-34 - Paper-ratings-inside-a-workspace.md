---
id: TASK-34
title: Paper ratings inside a workspace
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:13Z'
updated_date: '2026-12-24T08:29:15Z'
field_updated_at:
  status: '2026-12-24T08:29:15.984Z'
  assignee: '2026-12-24T08:29:15.984Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-17
priority: low
type: feature
ordinal: 34000
workflow_history:
  - at: '2026-12-24T08:29:15Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.4: 1 to 5 stars, one per member per paper, inside the workspace.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 One rating per member per paper, editable (test)
- [ ] #2 Shown on the paper page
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
