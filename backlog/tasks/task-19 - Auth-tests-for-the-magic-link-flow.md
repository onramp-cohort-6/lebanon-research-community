---
id: TASK-19
title: Auth tests for the magic-link flow
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:53Z'
updated_date: '2026-12-19T13:06:19Z'
labels:
  - testing
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 19000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (testing): auth flows tested. Ours is magic link and cookie sessions (the decision in task-2). Fill the gaps in the existing specs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A link works once, and not after it expires
- [x] #2 Requests are rate limited per address and per IP
- [x] #3 Session expiry and logout end access
- [x] #4 A protected route rejects an anonymous call with 401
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
