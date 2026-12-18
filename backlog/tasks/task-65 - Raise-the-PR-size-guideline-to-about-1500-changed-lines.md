---
id: TASK-65
title: Raise the PR size guideline to about 1,500 changed lines
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-18T09:01:41Z'
updated_date: '2026-12-18T09:01:54Z'
labels:
  - process
milestone: m-1
dependencies: []
ordinal: 64000
---

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 How-we-work, README, PROJECT_CONTEXT and the default Definition of Done say about 1,500 changed lines
- [x] #2 Every open task's Definition of Done says about 1,500; Done and archived tasks keep the rule they were checked against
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
