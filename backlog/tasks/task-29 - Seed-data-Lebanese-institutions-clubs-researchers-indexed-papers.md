---
id: TASK-29
title: 'Seed data: Lebanese institutions, clubs, researchers, indexed papers'
status: Done
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:52:06Z'
updated_date: '2026-12-23T15:23:29Z'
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
- [x] #1 Runs from an empty database in one command
- [x] #2 Lebanese institutions, two or more clubs and a lab, researchers with verified achievements, ratings
- [x] #3 Papers are already indexed, so the demo never waits
- [x] #4 Every demo step works on the seeded data
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
The vectors are real (gemini-embedding-001, 74 chunks, half a US cent). Checked with a real key on the seeded clubs: search finds the right paper, an off-topic search finds nothing, Ask answers with citations, Plain English and Summary stream real answers whose cited passages all exist, another club gets 404. Without a key, search and Ask find nothing in these papers.
<!-- SECTION:NOTES:END -->
