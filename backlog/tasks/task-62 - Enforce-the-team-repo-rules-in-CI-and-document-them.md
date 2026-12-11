---
id: TASK-62
title: Enforce the team repo rules in CI and document them
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-11T18:45:00Z'
labels:
  - infra
  - docs
milestone: m-0
dependencies: []
priority: high
type: chore
ordinal: 62000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
So the three of us work the same way, the repo checks the rules instead of leaving them to memory: a PR must start from the latest main, use the template with its task linked, have a Conventional Commit title, carry no secrets, and leave no console.log in the API. Only what is graded (Git discipline 10%, pass-bar items 13, 14 and 16, "no leftover debug logs") or protects main is checked; nothing else. What needs a repo admin (task-1) and what only the team can keep are written down in doc-1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A PR whose branch is behind main fails a check whose message says how to update it
- [ ] #2 A PR with no task ID in its description fails a check
- [ ] #3 A PR whose title is not a Conventional Commit fails a check
- [ ] #4 A secret scan over the whole history runs on every PR and passes on main today
- [ ] #5 console.log in apps/api/src fails lint
- [ ] #6 doc-1, README and AGENTS.md say: pull the latest main before starting, and why; what the repo checks; what needs the admin switch (task-1); what the team agrees on
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR
- [ ] #2 PR template filled, this task linked, under about 400 changed lines
- [ ] #3 Approved by a teammate before merge
<!-- DOD:END -->
