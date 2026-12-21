---
id: TASK-78
title: 'Club updates: a daily email summary'
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-20T15:57:14Z'
updated_date: '2026-12-20T17:15:56Z'
labels:
  - backend
milestone: m-3
dependencies:
  - TASK-77
  - TASK-52
priority: medium
ordinal: 78000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
For members who turned on Club updates (task-77): one email a day listing new or changed sessions and new papers in their clubs, only from clubs they are in when it is sent. Each email has a one-click unsubscribe for the category.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 One email per person per day at most (UNIQUE user and day), only clubs the person is in at send time (test)
- [x] #2 Sent only to people with Club updates turned on
- [x] #3 A one-click unsubscribe link and the List-Unsubscribe header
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
- [ ] #9 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #10 Tests cover the business logic this task adds
- [ ] #11 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #12 Request and response shapes live in packages/contracts
- [ ] #13 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #14 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #15 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #16 Approved by a teammate before merge
<!-- DOD:END -->
