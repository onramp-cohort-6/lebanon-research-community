---
id: TASK-85
title: Keep the HNSW vector index healthy as chunks are replaced
status: To Do
assignee: []
created_date: '2026-12-21T09:16:39Z'
updated_date: '2026-12-23T06:56:19Z'
labels:
  - backend
  - infra
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 84000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Every re-index deletes and inserts chunks. pgvector's HNSW index (paper_chunk_embedding_idx) keeps deleted entries until vacuum cleans them and grows slowly as rows churn, which costs recall and speed over time. But search (task-21, PR 62) and Ask this paper (task-27) do not use it: they compare all of a club's own passages, because the shared HNSW index returned 1 result of 50 for a small club. So first decide whether the index stays, and plan its upkeep only if it does.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 First: decide whether to keep paper_chunk_embedding_idx; if no query uses it, drop it in a migration and record why in the Decision Log, and the criteria below no longer apply
- [ ] #2 If it stays: a documented check shows the index's size against the live row count, and when it is worth rebuilding
- [ ] #3 If it stays: autovacuum settings for paper_chunk are reviewed for a table with frequent deletes, and changed in a migration if needed
- [ ] #4 If it stays: the rebuild procedure (REINDEX INDEX CONCURRENTLY) is in a new ops note, with how long it took on the seed data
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
