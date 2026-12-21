---
id: TASK-82
title: >-
  Track the embedding model and chunking rules, and catch up papers indexed
  under old ones
status: To Do
assignee: []
created_date: '2026-12-21T09:16:23Z'
updated_date: '2026-12-21T09:16:45Z'
labels:
  - backend
milestone: m-3
dependencies:
  - TASK-81
priority: medium
type: feature
ordinal: 81000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Each chunk records its embedding model, but nothing re-embeds rows from an older model, and changes to the chunking rules (CHUNK_OPTIONS, the heading and paragraph heuristics in paper-text.ts) are not recorded at all, so papers indexed under old rules cannot be found. Old and new vectors have the same size but different meanings: a search that mixes them returns wrong results without an error.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An index version (the chunking rules) is a constant next to CHUNK_OPTIONS and is stored on every indexed paper; changing the rules means raising it
- [ ] #2 A background job re-indexes, a few papers at a time, every paper whose embedding model or index version is not the current one, through the same run-and-switch as task-81
- [ ] #3 Search and Ask this paper read only chunks of the current embedding model (with task-21 and task-27)
- [ ] #4 The job's cost is estimated before it runs and logged as it runs; it uses the Batch API once task-64 exists
- [ ] #5 A Decision Log line records the current chunk size, overlap and why, and the procedure for changing the model or the rules
- [ ] #6 Tests: a paper with an old model or old index version is picked up and re-indexed; current papers are left alone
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
