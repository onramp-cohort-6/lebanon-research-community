---
id: TASK-102
title: A past or mistaken institution can be marked or removed on a profile
status: To Do
assignee: []
created_date: '2026-12-27T12:19:02Z'
labels:
  - frontend
milestone: m-3
dependencies: []
priority: medium
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Raef, review of #93: after choosing LAU by mistake in Settings and correcting it to AUB, LAU stays on the public profile with nothing marking it as past. The only way to remove it is to choose it again, then None.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The profile shows which institution is the current one, and marks the others as past
- [ ] #2 In Settings I can remove a past institution from my profile
- [ ] #3 Verified achievements and other people's rights do not change when I remove one (test)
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
