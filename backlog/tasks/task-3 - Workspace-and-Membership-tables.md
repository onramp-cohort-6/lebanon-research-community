---
id: TASK-3
title: Workspace and Membership tables
status: Done
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:32Z'
updated_date: '2026-12-13T12:36:07Z'
labels:
  - backend
milestone: m-0
dependencies: []
priority: high
type: feature
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The tenant. Nothing private can be built until it exists (PROJECT_CONTEXT.md sections 2, 3 and 5; DATABASE_DESIGN.md 7.2). Workspace has a kind (CLUB, LAB, PERSONAL) and a join policy (OPEN, APPROVAL_REQUIRED, INVITE_ONLY); a lab belongs to an Organization. Membership gives a user one role (ADMIN, MODERATOR, MEMBER) in one workspace. JoinRequest and Invitation come with their own tasks. Critical path: most of the board waits on this and task-4, so whoever has the most hours this week takes it first.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The migration adds Workspace and Membership and starts with SET lock_timeout = '5s'
- [x] #2 Membership is unique per workspace and user, and indexed by workspaceId
- [x] #3 Every new account gets its personal workspace when it finishes /welcome
- [x] #4 The seed creates two clubs and one lab with a member in each role
- [x] #5 CHECK: a LAB has an organizationId (PROJECT_CONTEXT.md section 6)
- [x] #6 One PERSONAL workspace per user (partial unique index)
- [x] #7 A lab's unitId has the composite foreign key (unitId, organizationId), which keeps the unit inside the lab's organization, plus CHECK unitId IS NULL OR organizationId IS NOT NULL, because Postgres skips that key when organizationId is null (DATABASE_DESIGN.md section 8)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 400 changed lines
- [x] #8 Approved by a teammate before merge
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Merged in PR #7 by Raef Krayem on 2026-12-13 (his merge is the teammate sign-off; no separate GitHub review). PR #7 ran about 750 changed lines, over the 400 guide, as its description said. AC #3 and #6 (the personal workspace) were reversed the same day by task-63 after Chris's ERD audit.
<!-- SECTION:FINAL_SUMMARY:END -->
