---
id: TASK-94
title: Choose or change your affiliation after the first visit
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-26T08:30:19Z'
updated_date: '2026-12-26T08:30:57Z'
labels:
  - frontend
  - backend
milestone: m-1
dependencies: []
priority: medium
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Only the welcome form sets a primary affiliation. Someone whose requested institution is approved later, or who changes jobs, cannot choose it anywhere. Raised by Raef on #87 (task-55). PATCH /me already adds or replaces the primary affiliation; it cannot remove one.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Settings shows my institution and title, and I can choose another one or none
- [ ] #2 The 'My institution isn't listed' request form is reachable from there
- [ ] #3 Verified achievements and other people's rights do not change when I change affiliation (test)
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
