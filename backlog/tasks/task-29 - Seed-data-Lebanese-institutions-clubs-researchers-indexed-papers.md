---
id: TASK-29
title: 'Seed data: Lebanese institutions, clubs, researchers, indexed papers'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:52:06Z'
updated_date: '2026-12-23T12:19:19Z'
labels:
  - infra
  - backend
milestone: m-3
dependencies:
  - TASK-12
  - TASK-13
  - TASK-16
  - TASK-17
  - TASK-20
priority: high
type: feature
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (DevOps): a seeding script that works from a clean database with realistic demo data across at least two tenants. It also carries the demo script (PROJECT_CONTEXT.md section 9).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Runs from an empty database in one command
- [ ] #2 Lebanese institutions, two or more clubs and a lab, researchers with verified achievements, ratings
- [ ] #3 Papers are already indexed, so the demo never waits
- [ ] #4 Every demo step works on the seeded data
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
