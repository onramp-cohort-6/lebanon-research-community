---
id: TASK-131
title: Filters and tabs do nothing on Safari 16
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2027-01-01T20:28:41Z'
updated_date: '2027-01-01T20:29:16Z'
labels:
  - frontend
milestone: m-5
dependencies: []
priority: medium
type: bug
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
URLSearchParams.size exists only from Safari 17 and Chrome 113, and Next.js 16 supports Safari 16.4 and Chrome 111. Three pages test it to build their address, so there every filter goes to the plain page. Found in the review of #105, which has the same line on the feed page.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sorting and topics on Papers, the tabs on Connections and the filters on Verification work in a browser without URLSearchParams.size
- [x] #2 No page reads URLSearchParams.size
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->
