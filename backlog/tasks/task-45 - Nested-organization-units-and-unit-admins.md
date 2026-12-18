---
id: TASK-45
title: Nested organization units and unit admins
status: To Do
assignee: []
created_date: '2026-12-07T11:52:29Z'
updated_date: '2026-12-07T13:19:44Z'
labels:
  - backend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 8. The tables already nest on main (parentId, depth); Core uses units flat. Moving a unit stays out (task-8).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Units nest up to the depth limit
- [ ] #2 A unit admin's rights cover the unit and everything below it (test)
- [ ] #3 A researcher can ask a unit to verify; the mark reads Verified by <unit>, <organization>; the queue shows each admin the entries in their scope (test). Today (task-12, Jihad's call 4A, Dec 14) a unit admin's queue holds only their own unit's entries: this task widens it to the units below (AchievementsService.queue and canReview), so the seeded FAS admin sees Computer Science and Physics requests
- [ ] #4 Unit endpoints: GET and POST /organizations/:id/units, PATCH (rename only) and DELETE /organizations/:id/units/:unitId, and PUT /organizations/:id/admins with an optional unitId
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
