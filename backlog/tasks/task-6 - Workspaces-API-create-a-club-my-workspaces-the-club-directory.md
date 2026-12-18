---
id: TASK-6
title: 'Workspaces API: create a club, my workspaces, the club directory'
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:51:36Z'
updated_date: '2026-12-18T18:51:19Z'
labels:
  - backend
  - frontend
milestone: m-0
dependencies:
  - TASK-4
priority: high
type: feature
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The first real tenant slice, UI to API to database. Contracts exist in packages/contracts/src/workspaces (club-card, club-list, workspace-list, workspace-summary). The directory card is public and small (PROJECT_CONTEXT.md section 5): name, kind, tags, member count, join policy, score. It never shows papers.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Create a club; its creator becomes ADMIN
- [ ] #2 List my workspaces (clubs and labs) with my role in each
- [ ] #3 The club directory returns the card fields only
- [ ] #4 The clubs pages and the workspace switcher run on the real API
- [ ] #5 A create-club form (the screens have none yet)
- [ ] #6 A profile lists the person's clubs as directory cards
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
