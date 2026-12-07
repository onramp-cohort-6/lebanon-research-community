---
id: TASK-1
title: 'Protect main: one approval and green CI before merge'
status: To Do
assignee: []
created_date: '2026-12-07T11:51:29Z'
labels:
  - infra
milestone: m-0
dependencies: []
priority: high
type: chore
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PRs #1 to #4 were merged without a teammate's approval. The guide's pass bar (item 13) and Git discipline (10%) need every PR approved by a teammate and no direct pushes to main. Turn on a branch ruleset for main. If none of us has admin rights on the repo, ask Moustafa to turn it on.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Direct pushes to main are refused
- [ ] #2 A PR needs one approval from someone other than its author before it can merge
- [ ] #3 CI must pass before merge
- [ ] #4 Checked once by trying a direct push and seeing it refused
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Approved by a teammate before merge
<!-- DOD:END -->
