---
id: TASK-85
title: Keep the HNSW vector index healthy as chunks are replaced
status: To Do
assignee: []
created_date: '2026-12-21T09:16:39Z'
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
Every re-index deletes and inserts chunks. pgvector's HNSW index (paper_chunk_embedding_idx) keeps deleted entries until vacuum cleans them and grows slowly as rows churn, which costs recall and speed over time. Plan its upkeep before papers refresh often.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A documented check shows the index's size against the live row count, and when it is worth rebuilding
- [ ] #2 Autovacuum settings for paper_chunk are reviewed for a table with frequent deletes, and changed in a migration if needed
- [ ] #3 The rebuild procedure (REINDEX INDEX CONCURRENTLY) is in docs/row-level-security.md or a new ops note, with how long it took on the seed data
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
