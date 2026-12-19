---
id: TASK-66
title: Remove a connection (disconnect)
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-18T09:19:01Z'
updated_date: '2026-12-19T08:01:40Z'
field_updated_at:
  content: '2026-12-19T08:01:40.445Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies: []
ordinal: 64000
workflow_history:
  - at: '2026-12-19T08:01:40Z'
    checked: {ac: [4], dod: [1, 7]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Follow-up to task-11 (decided while building it). Either person can end an ACCEPTED connection from the other's profile or from the My connections tab. Open question for the team: does the person who was removed get told, and can either of them ask again at once?
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 DELETE /researchers/:id/connection also ends an ACCEPTED connection, for either of the two people
- [x] #2 A Remove button with a confirm step on the profile and in the My connections tab
- [x] #3 Both people's connection counts and mutual counts drop at once (test)
- [x] #4 The demo-people script still adds and removes cleanly
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
