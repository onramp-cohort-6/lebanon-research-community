---
id: TASK-30
title: 'UI states: empty, loading, errors, blocked actions'
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:52:07Z'
updated_date: '2026-12-24T18:47:31Z'
labels:
  - frontend
milestone: m-3
dependencies:
  - TASK-16
  - TASK-21
  - TASK-28
priority: medium
type: feature
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.10. Every message says what happened and what to do next.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Empty: an empty library, a search with no close match
- [x] #2 Loading: directory skeletons, AI answers as they stream
- [x] #3 Errors: the AI rate limit, an AI failure
- [x] #4 Blocked: a non-member rating, an admin rating their own club, a paper from another workspace (not found in this workspace)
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
