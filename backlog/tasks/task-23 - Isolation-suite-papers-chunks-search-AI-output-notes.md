---
id: TASK-23
title: 'Isolation suite: papers, chunks, search, AI output, notes'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:58Z'
updated_date: '2026-12-24T08:28:53Z'
field_updated_at:
  status: '2026-12-24T08:28:53.740Z'
  assignee: '2026-12-24T08:28:53.740Z'
labels:
  - testing
milestone: m-3
dependencies:
  - TASK-21
  - TASK-22
  - TASK-27
  - TASK-31
  - TASK-32
  - TASK-34
priority: high
type: feature
ordinal: 23000
workflow_history:
  - at: '2026-12-24T08:28:53Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md section 8, test 3, and the demo's last step: search and direct access cannot reach the first club's paper while the isolation tests pass in CI.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A member of A cannot reach B's papers, full text, chunks, summaries, chats, notes or search results through any endpoint
- [ ] #2 The suite runs in CI
- [ ] #3 Also covers ratings, sessions and a paper's PDF through /files/:id/content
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
