---
id: TASK-68
title: A Makefile for the common commands
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-18T16:29:40Z'
labels:
  - infra
milestone: m-1
dependencies: []
ordinal: 65000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 make help lists every target with one line each
- [x] #2 Each target runs the matching npm script, so package.json stays the one source of truth
- [x] #3 README names make as an optional shortcut
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
