---
id: TASK-35
title: Institution leaderboard
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:15Z'
updated_date: '2026-12-24T11:14:16Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-12
priority: low
type: feature
ordinal: 35000
field_updated_at:
  status: '2026-12-24T11:02:32.982Z'
  assignee: '2026-12-24T11:02:32.982Z'
workflow_history:
  - at: '2026-12-24T11:02:32Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.1: institutions ranked by verified achievements in the last 12 months, refreshed nightly.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A nightly repeatable BullMQ job computes the ranking
- [x] #2 Shown on the community page (researchers and institutions); no screen has a leaderboard yet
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
