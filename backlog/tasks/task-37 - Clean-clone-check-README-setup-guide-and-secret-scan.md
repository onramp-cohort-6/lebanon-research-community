---
id: TASK-37
title: Clean clone check, README setup guide and secret scan
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:18Z'
updated_date: '2026-12-26T08:31:00Z'
labels:
  - infra
  - docs
milestone: m-4
dependencies:
  - TASK-29
priority: high
type: chore
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Pass-bar items 2, 15 and 16: the app runs from a clean clone with the documented steps, .env.example is complete, and no secret is anywhere in the history.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 On a fresh clone, following only the README, the app runs, seeds and passes the demo script
- [ ] #2 .env.example lists every variable the code reads
- [ ] #3 A secret scan (gitleaks, for example) over the whole history finds nothing
- [ ] #4 CI is green on the final commit
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Approved by a teammate before merge
<!-- DOD:END -->
