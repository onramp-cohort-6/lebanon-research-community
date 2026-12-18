---
id: TASK-42
title: Recommendations with reasons
status: To Do
assignee: []
created_date: '2026-12-07T11:52:25Z'
updated_date: '2026-12-07T12:53:55Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.8.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each suggestion says why
- [ ] #2 Never uses private papers or notes from workspaces the user is not in (test)
- [ ] #3 Not interested and add to library are stored (RecommendationFeedback); a dismissed paper is not suggested again
- [ ] #4 A BullMQ job writes Recommendation rows from public data and the user's own clubs (DATABASE_DESIGN.md section 2)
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
