---
id: TASK-10
title: Researcher directory and profiles on the real API
status: To Do
assignee: []
created_date: '2026-12-07T11:51:40Z'
updated_date: '2026-12-07T12:53:38Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies: []
priority: medium
type: feature
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The public layer (PROJECT_CONTEXT.md 4.1). ResearcherProfile exists; contracts in packages/contracts/src/researchers. Independent of the tenant work, so anyone can take it in Sprint 1 when nothing there is Ready.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 List researchers with filters: field, city (including abroad), affiliation, has verified achievements
- [ ] #2 One profile: headline, bio, links, affiliations, verified achievement count, clubs as directory cards only
- [ ] #3 The community and profile pages run on the real API
- [ ] #4 Unit test for the filters
- [ ] #5 Search researchers by name (the search page)
- [ ] #6 A profile shows interests and connections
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
