---
id: TASK-3
title: Workspace and Membership tables
status: To Do
assignee: []
created_date: '2026-12-07T11:51:32Z'
updated_date: '2026-12-07T12:53:37Z'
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
- [ ] #1 The migration adds Workspace and Membership and starts with SET lock_timeout = '5s'
- [ ] #2 Membership is unique per workspace and user, and indexed by workspaceId
- [ ] #3 CHECK keeps a lab's unit inside its organization: unitId IS NULL OR organizationId IS NOT NULL
- [ ] #4 Every new account gets its personal workspace when it finishes /welcome
- [ ] #5 The seed creates two clubs and one lab with a member in each role
- [ ] #6 CHECK: a LAB has an organizationId (PROJECT_CONTEXT.md section 6)
- [ ] #7 One PERSONAL workspace per user (partial unique index)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
