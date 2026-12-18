---
id: TASK-51
title: API-wide rate limit and a safe error handler
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T12:41:08Z'
updated_date: '2026-12-18T18:21:23Z'
labels:
  - backend
  - testing
milestone: m-3
dependencies: []
priority: medium
type: feature
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (security): rate limiting, and a global error handler that never leaks stack traces or internal details. Today only magic links and file uploads are limited.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every API route is rate limited per user or IP; over the limit returns 429 with Retry-After (test)
- [ ] #2 An unexpected error returns a generic 500 with no stack trace, query or file path (test)
- [ ] #3 A validation error returns 400 with field messages and nothing internal (test)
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
