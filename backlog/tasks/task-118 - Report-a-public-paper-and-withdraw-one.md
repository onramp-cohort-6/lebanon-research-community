---
id: TASK-118
title: Report a public paper, and withdraw one
status: To Do
assignee: []
created_date: '2026-12-31T08:32:13Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-114
priority: medium
type: feature
ordinal: 102000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Needed before community papers open (task-119). Any signed-in user can report a public paper: wrong author, no right to share, spam, copied, other. Reports go to the review page.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A signed-in user reports a paper with a reason; one open report per person and paper, under a rate limit (test)
- [ ] #2 An admin dismisses the report, hides the paper, or withdraws it
- [ ] #3 A hidden paper leaves the catalog, public search and profiles until it is decided (test)
- [ ] #4 An author withdraws a paper they submitted
- [ ] #5 A withdrawn paper keeps its page with a public note and the date, and its PDF can no longer be opened (test)
- [ ] #6 The person who reported is never named to the author (test)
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
