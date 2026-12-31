---
id: TASK-127
title: 'Club settings: who the authors can be, and which paper types'
status: To Do
assignee: []
created_date: '2026-12-31T08:32:53Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-122
  - TASK-123
priority: low
type: enhancement
ordinal: 111000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two more rules for papers under a club's name, if clubs ask for them.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An ADMIN chooses the authors allowed: members only, at least one member (default), or anyone (test for each)
- [ ] #2 Only confirmed co-authors count as members of the club (test)
- [ ] #3 An ADMIN chooses the paper types allowed; all by default (test)
- [ ] #4 The form says which rule a paper breaks before it is sent
- [ ] #5 Co-authors from outside the club get no access to it (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->
