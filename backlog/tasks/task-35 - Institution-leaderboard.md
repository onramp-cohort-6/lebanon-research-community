---
id: TASK-35
title: Institution leaderboard
status: To Do
assignee: []
created_date: '2026-12-07T11:52:15Z'
updated_date: '2026-12-07T13:19:40Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-12
priority: low
type: feature
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.1: institutions ranked by verified achievements in the last 12 months, refreshed nightly.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A nightly repeatable BullMQ job computes the ranking
- [ ] #2 Shown on the community page (researchers and institutions); no screen has a leaderboard yet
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
