---
id: TASK-116
title: Confirm an ORCID iD by signing in to ORCID
status: To Do
assignee: []
created_date: '2026-12-31T08:32:05Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-113
priority: low
type: feature
ordinal: 100000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The ORCID on a profile is typed by hand, so it proves nothing. With ORCID's sign-in, the iD is confirmed, and task-115 can compare it with the iDs Crossref lists for a paper's authors. Optional for users: without it, their papers may wait for a person.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A user connects and disconnects ORCID from settings; the profile shows that the iD is confirmed
- [ ] #2 A confirmed iD that matches the paper's author list is accepted without a review (test)
- [ ] #3 One ORCID iD belongs to one account (test)
- [ ] #4 Editing the iD by hand removes the confirmation (test)
- [ ] #5 The keys are environment variables, and the app works without them
- [ ] #6 Tests use a fake ORCID server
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
