---
id: TASK-128
title: Filter papers by label and type, and add a DOI later
status: To Do
assignee: []
created_date: '2026-12-31T08:32:57Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-119
priority: low
type: enhancement
ordinal: 112000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Readers narrow the catalog and search by label and type. An author whose community paper is later published adds its DOI, and the paper keeps its page.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The Papers page and search filter by label and by type; the search index and INDEX_VERSION are updated (AGENTS.md)
- [ ] #2 An author adds a DOI or arXiv id to their community paper; the match with its title and authors is checked, and a doubtful one goes to the review page (test)
- [ ] #3 The label changes and the page address stays the same
- [ ] #4 If the catalog already has that DOI, the two become one paper, and reading lists and club copies are kept (test)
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
