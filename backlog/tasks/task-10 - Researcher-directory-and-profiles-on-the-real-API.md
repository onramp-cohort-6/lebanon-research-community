---
id: TASK-10
title: Researcher directory and profiles on the real API
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:40Z'
updated_date: '2026-12-18T19:00:08Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-12
priority: medium
type: feature
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The public layer (PROJECT_CONTEXT.md 4.1). ResearcherProfile exists; contracts in packages/contracts/src/researchers. It waits only on achievements (task-12), not on the tenant work. A profile's clubs come with task-6, its connections with task-11 and its interests and the field filter with task-25.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The community and profile pages run on the real API
- [x] #2 Unit test for the filters
- [x] #3 Search researchers by name (the search page)
- [x] #4 List researchers with filters: city (including abroad), affiliation, has verified achievements
- [x] #5 One profile: headline, bio, links, affiliations, verified achievement count
- [x] #6 The profile lists the researcher's achievements, each verified one marked Verified by the organization (moved from task-12, Dec 14; the achievement table and its API come from task-12)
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
