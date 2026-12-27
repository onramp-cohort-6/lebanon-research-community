---
id: TASK-91
title: 'Topics follow-up: CodeRabbit''s review of #82'
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-25T07:20:27Z'
updated_date: '2026-12-25T07:26:57Z'
labels:
  - api
milestone: Sprint 3
dependencies: []
ordinal: 86000
field_updated_at:
  status: '2026-12-25T07:20:36.331Z'
  assignee: '2026-12-25T07:20:36.331Z'
workflow_history:
  - at: '2026-12-25T07:20:30Z'
    status: To Do
  - at: '2026-12-25T07:20:36Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
CodeRabbit reviewed #82 (task-25) before it merged; four of its five comments hold (the fifth, comparing club tags sorted, was already fixed on main).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Each topics e2e test sets up the interests it checks, so it passes alone and in any order
- [x] #2 db:seed and db:demo -- add tag a person or club only when that run creates it, so a cleared set stays cleared
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
