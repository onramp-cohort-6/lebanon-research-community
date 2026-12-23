---
id: TASK-81
title: 'Re-index without downtime: build the new chunks beside the old, then switch'
status: To Do
assignee: []
created_date: '2026-12-21T09:16:21Z'
updated_date: '2026-12-23T06:56:07Z'
labels:
  - backend
milestone: m-5
dependencies: []
priority: medium
type: feature
ordinal: 80000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PaperIndexService.index deletes all of a paper's chunks when a new run starts and only then rebuilds them. Until the run ends (and for good if it fails), search and Ask this paper find nothing in that paper. With papers refreshed often (task-80), every refresh would hide the paper for minutes. Build the new run's chunks next to the current ones and switch in one transaction.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 paper_chunk rows carry the indexing run they belong to; reads (reader, search, Ask this paper) use only the paper's current run
- [ ] #2 A new run writes its chunks beside the current ones; when it finishes, one transaction makes it current and deletes the old run's chunks
- [ ] #3 A run that fails leaves the previous chunks in use and the paper searchable, with the failure shown
- [ ] #4 Chunks of abandoned runs (replaced or failed) are deleted by a cleanup job, so they never pile up
- [ ] #5 Tests: during a re-index the old chunks are still found; after it, only the new ones; after a failed re-index, the old ones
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
