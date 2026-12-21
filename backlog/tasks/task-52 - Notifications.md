---
id: TASK-52
title: Notifications
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T12:41:09Z'
updated_date: '2026-12-20T17:19:14Z'
labels:
  - backend
  - frontend
  - infra
milestone: m-3
dependencies:
  - TASK-12
  - TASK-13
  - TASK-14
priority: medium
type: feature
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md sections 6 and 7 (idempotent notifications, a Core worker) and docs/schema-review.md (week 4). The screens call GET /me/notifications and PUT /me/notifications/read. Moved from Stretch to Core by the documents check (Dec 7): the spec's Stretch list does not name it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Join decisions, invitations and verification results notify the person, through a BullMQ job that carries workspaceId
- [x] #2 Mark as read
- [x] #3 A notification never reveals data from a workspace the person is not in (test)
- [x] #4 A re-run job never notifies twice: UNIQUE(idempotencyKey) (test)
- [x] #5 The bell and the unread badge run on the real API
- [x] #6 An achievement decision notifies its owner (from task-12): PATCH /achievements/:id/review, verified (by which institution) or rejected (with the reason). Enqueue it in AchievementsService.review after the audit row. That job carries no workspaceId: verification belongs to an institution, not a workspace (task-12, Jihad's call 5A), so it is the exception to #1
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
