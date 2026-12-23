---
id: TASK-49
title: 'Club settings: edit details and join policy'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T12:41:05Z'
updated_date: '2026-12-23T12:19:32Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-6
  - TASK-14
priority: medium
type: feature
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md section 3: a club ADMIN changes its settings and join policy. No screen or task had it (coverage audit, Dec 7).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An ADMIN edits name, description, cadence, city or online, tags and join policy; anyone else gets 403 (test)
- [ ] #2 Changing the join policy leaves pending requests and invitations valid (test)
- [ ] #3 A settings form reachable from the club page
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
