---
id: TASK-110
title: Raef's review notes on the wording PR
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-27T16:47:15Z'
updated_date: '2026-12-27T16:50:36Z'
labels:
  - frontend
milestone: m-4
dependencies: []
priority: low
ordinal: 91000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Three small points from Raef's review of #99. The notifications menu said there were none while it was still loading or after it failed; the sign-in page said Try again with nothing to press; expired and used links were still called magic links.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The notifications menu shows a loading line, and an error line with a retry, instead of saying there are none
- [x] #2 The sign-in page has a Try again button when the server did not answer or failed
- [x] #3 Messages about an unknown, used or expired link call it a sign-in link
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [x] #7 Approved by a teammate before merge
<!-- DOD:END -->
