---
id: TASK-72
title: Split CI into parallel jobs behind one gate
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-19T17:38:43Z'
updated_date: '2026-12-19T17:52:48Z'
labels:
  - infra
  - testing
milestone: m-3
dependencies: []
priority: high
type: chore
ordinal: 66000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
CI runs lint, types, unit tests, format and build one after another, so one failure hides the rest. Nothing builds the Docker images, notices a schema change without its migration, or reports vulnerable dependencies. Split the checks into parallel jobs, add the missing ones, and end with one ci-passed job, so protecting main (task-1) needs a single CI check.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Lint, types, unit, format and build each run as their own parallel job, and one failure does not stop the others
- [x] #2 The e2e tests and the README quick start are separate jobs
- [x] #3 A schema change without its migration fails CI
- [ ] #4 The api and web Docker images are built on every PR
- [x] #5 High-severity advisories in production dependencies show as a warning and do not block a PR
- [x] #6 ci-passed fails when any other CI job fails, is cancelled or is skipped
- [x] #7 How we work, README and AGENTS.md describe the new jobs
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
