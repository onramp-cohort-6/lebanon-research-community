---
id: TASK-49
title: 'Club settings: edit details and join policy'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T12:41:05Z'
updated_date: '2026-12-23T13:00:02Z'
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
- [x] #2 Changing the join policy leaves pending requests and invitations valid (test)
- [x] #3 A settings form reachable from the club page
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tags in AC 1 wait for task-25: no topic tables exist yet, as in club creation. The rest of AC 1 is built and tested. A renamed club keeps its slug.
<!-- SECTION:NOTES:END -->
