---
id: TASK-18
title: Home page without the feed
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:51:51Z'
updated_date: '2026-12-23T21:20:44Z'
labels:
  - frontend
milestone: m-1
dependencies:
  - TASK-6
  - TASK-12
  - TASK-17
priority: medium
type: feature
ordinal: 18000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Home is the posts feed today, and the feed is Stretch (PROJECT_CONTEXT.md section 9). Unless task-2's answer keeps the feed, home shows what Core has: my workspaces, clubs to join, recent verified achievements.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Home uses only Core data, on the real API
- [ ] #2 No feed mock is left on home
- [ ] #3 Home shows what I was reading (GET /me/reading), from real data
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
