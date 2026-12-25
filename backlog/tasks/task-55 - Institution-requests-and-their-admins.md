---
id: TASK-55
title: Institution requests and their admins
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T12:53:40Z'
updated_date: '2026-12-25T07:44:12Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-12
priority: low
type: feature
ordinal: 55000
field_updated_at:
  status: '2026-12-25T07:29:24.940Z'
  assignee: '2026-12-25T07:29:24.940Z'
workflow_history:
  - at: '2026-12-25T07:29:24Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The platform admin console (/organizations) approves or rejects requests to add an institution, but nothing sends a request and approval names no admin: today organization admins come only from the seed (documents check, Dec 7). Organization.status and requestedById already exist. If time is short, the seed stays the only source and this moves to Stretch (task-2).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A signed-in user requests an institution that is not listed; it appears in the console as PENDING
- [x] #2 Approval makes the requester its first organization-wide admin (test)
- [x] #3 An organization-wide admin grants or removes admins (PUT /organizations/:id/admins); each change writes an AuditLog row (test)
- [x] #4 A request form where a user picks an affiliation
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
