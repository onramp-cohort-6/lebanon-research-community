---
id: TASK-130
title: Hourly limit on adding papers to a club
status: To Do
assignee: []
created_date: '2027-01-01T20:00:35Z'
labels:
  - backend
milestone: m-5
dependencies: []
references:
  - https://github.com/onramp-cohort-6/lebanon-research-community/pull/113
priority: medium
type: enhancement
ordinal: 114000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From Raef's review of task-117. Adding a paper allows 20 a minute and usually costs one AI call to index it, so one person could use the club's 1,000 calls for the month in about 50 minutes. In an open club that can be anyone who joins. Uploads and Add my paper already allow 30 an hour.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 POST /workspaces/:workspaceId/papers allows 30 an hour per person, then answers 429 (test)
- [ ] #2 The website shows the limit's message
- [ ] #3 ARCHITECTURE.md lists the limit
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
