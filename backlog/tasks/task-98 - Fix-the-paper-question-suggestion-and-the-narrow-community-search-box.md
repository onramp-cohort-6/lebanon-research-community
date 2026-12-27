---
id: TASK-98
title: Fix the paper question suggestion and the narrow community search box
status: Done
assignee:
  - '@RaefKrayem'
created_date: '2026-12-26T17:18:04Z'
updated_date: '2026-12-26T17:19:33Z'
labels:
  - frontend
milestone: m-4
dependencies: []
priority: low
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Two small problems found by clicking through the app. The Ask tab suggested a question about recurrence on every paper, because the text was written for one paper. On wide screens the community search box shared one row with all the filters and shrank to 72 px.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The suggested questions on the Ask tab make sense for any paper
- [x] #2 The community search box shows its full placeholder at desktop width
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
