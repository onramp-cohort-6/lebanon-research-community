---
id: TASK-121
title: Choose who can open a public paper's PDF
status: To Do
assignee: []
created_date: '2026-12-31T08:32:26Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-119
priority: medium
type: feature
ordinal: 105000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The title and abstract of an accepted paper are public. The author chooses who opens the PDF. We hold a copy only when the author has the right to share it or its license allows copies; otherwise the page links to the original.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The author chooses everyone, signed-in users or one of their clubs, and can change it later
- [ ] #2 Each choice is enforced when the file is requested, not only in the page (test for a visitor, a user and a member)
- [ ] #3 Links to the file expire
- [ ] #4 The page shows the license when it is known
- [ ] #5 With no PDF here, the page shows the abstract and a link to the original
- [ ] #6 An author of a paper with a DOI or arXiv id can add a PDF after confirming their right to share it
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
