---
id: TASK-11
title: 'Connections: send, accept, decline, withdraw'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:42Z'
updated_date: '2026-12-18T08:44:36Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.1 and section 8 (tests that matter). Independent of the tenant work. Design: canonical pair columns (userLowId, userHighId, requesterId) and one unique key block self-connections and requests in both directions (docs/schema-review.md section 5).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Connection table and the four actions
- [ ] #2 Nobody can connect to themselves (test)
- [ ] #3 If A already asked B, B cannot send a separate request back (test)
- [ ] #4 The connect button on a profile runs on the real API
- [ ] #5 A profile lists the person's connections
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
