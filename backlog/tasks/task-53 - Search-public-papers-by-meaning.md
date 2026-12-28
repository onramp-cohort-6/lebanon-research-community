---
id: TASK-53
title: Search public papers by meaning
status: To Do
assignee: []
created_date: '2026-12-07T12:41:10Z'
updated_date: '2026-12-27T15:48:17Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-2
  - TASK-50
priority: high
type: feature
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A user describes what they need in their own words and finds public papers on it, from the Papers page and the search box at the top. As in a club library (task-105), they never choose how to search. Needs one abstract-level vector per paper on Paper, never PaperChunk (DATABASE_DESIGN.md section 3; it says 1,024 numbers, but the model in use gives 1,536). These embeddings belong to no club, which the guide's rule that embeddings carry a tenant does not foresee: agree it with Moustafa first (task-2). Summaries of public papers are task-107.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Moustafa's answer on embeddings without a tenant is in the Decision Log before the migration is written
- [ ] #2 New public papers get a vector in a background job, and a script fills the existing ones
- [ ] #3 The Papers page and the top search box find papers by words, then by meaning when few match, with no choice to make
- [ ] #4 A search nothing is close to shows an empty state
- [ ] #5 Search by meaning reads public papers only, never a club's private chunks (test)
- [ ] #6 Under the AI rate limit; word matches still show when the AI is slow, down or past a limit (test)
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
