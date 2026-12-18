---
id: TASK-14
title: Invitations for invite-only clubs
status: To Do
assignee: []
created_date: '2026-12-07T11:51:45Z'
updated_date: '2026-12-07T12:41:03Z'
labels:
  - backend
  - infra
milestone: m-1
dependencies:
  - TASK-13
priority: medium
type: feature
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
INVITE_ONLY: an admin invites by user or by email. Each invitation has a token, a role and an expiry. The email goes out as a BullMQ job that carries workspaceId (guide: isolated background jobs).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Invite by user or by email; accept with the token
- [ ] #2 Expired or already used tokens are refused (tests)
- [ ] #3 The mail job carries workspaceId and runs on the existing mail worker
- [ ] #4 The email shows in Mailpit locally
- [ ] #5 An invite form on the members page and a page that accepts the invitation link (the screens have neither yet)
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
