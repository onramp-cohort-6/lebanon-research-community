---
id: TASK-33
title: Reading lists (personal collections)
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:11Z'
updated_date: '2026-12-24T11:02:22Z'
field_updated_at:
  status: '2026-12-24T11:02:22.823Z'
  assignee: '2026-12-24T11:02:22.823Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-17
priority: medium
type: feature
ordinal: 33000
workflow_history:
  - at: '2026-12-24T11:02:22Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.5: papers organized into ordered reading lists. The screens keep them per person (GET, POST and DELETE /me/collections, and the library page), and a paper is saved into one with PUT /papers/:id/collections.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Create a collection, add and order papers, delete it
- [ ] #2 The collections pages run on the real API
- [ ] #3 A reading list belongs to one user; nobody else can read or change it (test)
- [ ] #4 Every user has one default list that cannot be deleted (partial unique index)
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
