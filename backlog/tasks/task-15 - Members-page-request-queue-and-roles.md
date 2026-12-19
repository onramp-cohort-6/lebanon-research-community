---
id: TASK-15
title: 'Members page: request queue and roles'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:47Z'
updated_date: '2026-12-19T20:20:11Z'
labels:
  - frontend
  - backend
milestone: m-1
dependencies:
  - TASK-11
  - TASK-12
  - TASK-13
priority: medium
type: feature
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.3: the queue shows each applicant's message, achievement count and mutual connections; admins change roles inline and can undo an approval.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The members list shows each role
- [ ] #2 The request queue shows message, achievement count and mutual connections
- [ ] #3 Change a role and undo an approval; ADMIN only (test)
- [ ] #4 The members page runs on the real API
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
