---
id: TASK-32
title: Club sessions, without RSVP
status: To Do
assignee: []
created_date: '2026-12-07T11:52:10Z'
updated_date: '2026-12-07T13:19:37Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-6
priority: low
type: feature
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.3: a title, a time, a place or online link, a host and an optional focus paper. RSVP is Stretch.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Create, edit and list sessions; only a MODERATOR or ADMIN creates them
- [ ] #2 Sessions on the club page run on the real API
- [ ] #3 My upcoming sessions across all my clubs (GET /me/sessions), shown on home too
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
