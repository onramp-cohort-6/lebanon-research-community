---
id: TASK-129
title: Remove a paper from a club library on the website
status: To Do
assignee: []
created_date: '2027-01-01T20:00:28Z'
labels:
  - frontend
milestone: m-5
dependencies: []
references:
  - https://github.com/onramp-cohort-6/lebanon-research-community/pull/113
priority: medium
type: feature
ordinal: 113000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
From Raef's review of task-117. The club settings say that admins and moderators can remove a paper, but no screen calls DELETE /workspaces/:workspaceId/papers/:paperId. Once every member can add papers, wrong ones will be more common.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An admin or moderator removes a paper from the library page or the paper page of the club
- [ ] #2 A confirmation says that everyone's notes, chats and ratings on the paper in this club are deleted too
- [ ] #3 Members do not see the action
- [ ] #4 The library list updates without a page reload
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
