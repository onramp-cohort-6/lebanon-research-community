---
id: TASK-105
title: One search box in a library, with no choice between words and meaning
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-27T14:26:54Z'
updated_date: '2026-12-27T14:36:55Z'
labels:
  - backend
  - frontend
milestone: m-4
dependencies:
  - TASK-21
  - TASK-24
priority: medium
type: enhancement
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The library page asks the person to choose between searching by words and by meaning (task-21, task-24). They should not have to know the difference: one box searches, and the API decides. Words come first because they cost no AI call; meaning is added when few papers have the words.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The library page has one search box and no choice of how to search, and its texts name neither way
- [ ] #2 Papers with the words come first; when fewer than 3 have them, the papers closest in meaning follow, none shown twice
- [ ] #3 A search with quoted words or a -word stays exact, and a search with enough word matches makes no AI call
- [ ] #4 When the AI is slow, down or past a limit, the papers found by words still show
- [ ] #5 Isolation test: another club's papers never appear, by words or by meaning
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
