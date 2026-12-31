---
id: TASK-108
title: Saved posts
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-27T15:47:21Z'
updated_date: '2026-12-27T19:22:21Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-41
priority: medium
type: feature
ordinal: 94000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from task-59. A user saves a post and finds it again on their Library page. SavedPost has the primary key (userId, postId) and savedAt (DATABASE_DESIGN.md section 3).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Save and unsave a post from its card and its page; saving twice changes nothing (test)
- [x] #2 A Saved posts tab in Library shows my saved posts, newest saved first, with keyset paging
- [x] #3 A saved club post disappears from the list once I leave that club (test)
- [x] #4 Nobody else can see what I saved (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->
