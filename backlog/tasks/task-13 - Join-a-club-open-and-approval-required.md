---
id: TASK-13
title: 'Join a club: open and approval required'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:44Z'
updated_date: '2026-12-19T18:39:44Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-6
priority: high
type: feature
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.3 and section 8. OPEN: a member at once. APPROVAL_REQUIRED: a join request with a message, then an admin approves or rejects it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Join an open club
- [x] #2 Send a join request with a message; one pending request per user per workspace (test); the user can cancel it
- [x] #3 An admin approves or rejects; a non-admin gets 403
- [x] #4 Tests for each policy
- [x] #5 The join buttons and the request flow run on the real API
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
