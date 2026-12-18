---
id: TASK-21
title: Search by meaning inside a workspace
status: To Do
assignee: []
created_date: '2026-12-07T11:51:55Z'
updated_date: '2026-12-07T12:44:10Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-2
dependencies:
  - TASK-20
priority: high
type: feature
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide: semantic search or RAG working and reachable from the frontend, scoped per tenant.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The query is embedded and matched against PaperChunk filtered by workspaceId
- [ ] #2 Results show the paper and the matching passage
- [ ] #3 An empty state when nothing is close
- [ ] #4 Isolation test: workspace B's chunks never appear in A's results
- [ ] #5 A search box on the club library page calls a workspace search endpoint whose shapes live in packages/contracts (the screens have neither yet: the only search by meaning box is on the public Papers page)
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
