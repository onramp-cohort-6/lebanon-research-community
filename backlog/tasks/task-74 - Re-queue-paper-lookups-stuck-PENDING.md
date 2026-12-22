---
id: TASK-74
title: Re-queue paper lookups stuck in PENDING
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-20T11:00:00Z'
updated_date: '2026-12-22T20:07:52Z'
field_updated_at:
  status: '2026-12-22T20:07:52.497Z'
  assignee: '2026-12-22T20:07:52.497Z'
labels:
  - library
milestone: m-2
dependencies:
  - TASK-17
ordinal: 74000
workflow_history:
  - at: '2026-12-22T20:07:52Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
If Redis is down when a paper is added, lookupQueue.add fails and the paper stays PENDING; adding it again in the same club gets a 409 first, so nothing re-queues it. A periodic sweep re-queues PENDING papers older than a few minutes (the job id already dedupes). From Mohamad's review of task-17 (PR #31, point 7).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A scheduled sweep re-queues lookups for papers PENDING longer than a set age
- [ ] #2 A paper already queued is not queued twice (same jobId)
- [ ] #3 A test shows a PENDING paper whose add failed to queue gets looked up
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
