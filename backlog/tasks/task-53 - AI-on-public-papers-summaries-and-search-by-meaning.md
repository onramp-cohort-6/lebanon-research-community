---
id: TASK-53
title: 'AI on public papers: summaries and search by meaning'
status: To Do
assignee: []
created_date: '2026-12-07T12:41:10Z'
updated_date: '2026-12-07T12:53:56Z'
labels:
  - ai
  - backend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The screens call GET /papers/:id/ai/:mode and POST /papers/semantic-search on the public catalog (PublicPaperSummary). Public embeddings would carry no workspace, which the guide's tenancy rule for embeddings does not foresee: decide with Moustafa first (task-2). Search uses Paper.embedding, one abstract-level vector per paper with an HNSW index, never PaperChunk (DATABASE_DESIGN.md section 3).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Public summaries cached per paper, mode and prompt version
- [ ] #2 Search by meaning over public papers only, never private chunks (test)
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
