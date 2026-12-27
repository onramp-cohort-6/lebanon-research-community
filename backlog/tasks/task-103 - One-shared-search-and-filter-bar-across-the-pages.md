---
id: TASK-103
title: One shared search and filter bar across the pages
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-27T13:56:10Z'
updated_date: '2026-12-27T14:26:10Z'
labels:
  - frontend
milestone: m-4
dependencies: []
priority: low
ordinal: 89000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Each page with a search box laid out its own filters: a row of selects on some, a separate mobile dropdown on others. One component now holds the search box and a filter button beside it. The filters open in a popover, and a badge on the button counts the active ones.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Clubs, Community, Papers, the verification queue and the club library use one shared search bar component
- [x] #2 The filter button opens a popover with that page's filters and a Clear all button
- [x] #3 With the popover closed, a badge on the button shows how many filters are active
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
