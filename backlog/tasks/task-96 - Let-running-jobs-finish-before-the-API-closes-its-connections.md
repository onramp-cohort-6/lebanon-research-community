---
id: TASK-96
title: Let running jobs finish before the API closes its connections
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-26T09:23:01Z'
updated_date: '2026-12-26T09:29:56Z'
labels:
  - backend
milestone: m-4
dependencies: []
priority: high
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
On shutdown, Nest runs onModuleDestroy (Prisma, Redis and SMTP close) before onApplicationShutdown, where @nestjs/bullmq waits for its workers. A job running at that moment loses the database, fails and is retried: indexing a paper then pays for its embedding twice. Found through a CI failure on main (paper-index.e2e, two ai_run rows five seconds apart).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 On shutdown the workers stop taking jobs and finish the running ones before the database, Redis and SMTP connections close
- [x] #2 A test closes the app in the middle of an indexing job: the paper is INDEXED, with one ai_run row
- [x] #3 That test fails without the fix
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
