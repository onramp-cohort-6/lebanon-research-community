---
id: TASK-70
title: Keep a Redis stall from piling limiter commands onto the shared connection
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-19T11:52:06Z'
updated_date: '2026-12-24T08:29:02Z'
field_updated_at:
  status: '2026-12-24T08:29:02.540Z'
  assignee: '2026-12-24T08:29:02.540Z'
labels:
  - backend
milestone: m-3
dependencies: []
priority: low
ordinal: 65000
workflow_history:
  - at: '2026-12-19T11:52:08Z'
    status: To Do
  - at: '2026-12-24T08:29:02Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found reviewing PR #29 (task-51). consumeLeniently stops waiting after 500 ms and lets the request through, but its MULTI/INCR/EXPIRE is still queued on the one ioredis connection that sessions, sign-in limits and uploads also use. During a Redis stall, every API request adds commands to that queue, so when Redis recovers, sign-in and session reads wait behind a backlog of limiter work. It matters only during a Redis outage or stall.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The API-wide limiter's commands cannot delay session reads, sign-in limits or uploads during a Redis stall (for example its own connection with a short command timeout and a bounded offline queue, or dropping its commands on timeout)
- [ ] #2 Sign-in and upload limits still fail closed
- [ ] #3 A test simulates a stalled Redis and shows a session read is not delayed by queued limiter commands
- [ ] #4 ARCHITECTURE.md describes the behaviour and has a Decision Log line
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
