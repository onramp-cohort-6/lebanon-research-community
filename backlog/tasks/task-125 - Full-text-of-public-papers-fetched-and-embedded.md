---
id: TASK-125
title: Full text of public papers, fetched and embedded
status: To Do
assignee: []
created_date: '2026-12-31T08:32:44Z'
labels:
  - ai
  - backend
milestone: m-5
dependencies:
  - TASK-115
  - TASK-119
priority: low
type: feature
ordinal: 109000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
For a paper with an id, fetch the text only from arXiv or a legal open-access copy, never from an address a user typed. Without one, the abstract is all we use. These chunks belong to no club, so they stay apart from PaperChunk; task-53 asks for Moustafa's answer on embeddings without a tenant first.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Text comes only from a list of allowed sources, with a time and size limit; other and internal addresses are refused (test)
- [ ] #2 The license is stored; a PDF is kept for readers only when the license allows it (test)
- [ ] #3 A community paper uses its uploaded PDF, after it is accepted (test)
- [ ] #4 Public chunks and club chunks never mix, in either direction (test)
- [ ] #5 The work runs in a background job, safe to repeat, with one embed call per batch
- [ ] #6 The cost of embedding the current catalog is measured on a sample before all of it is run
- [ ] #7 A withdrawn paper's text and vectors are deleted (test)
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
