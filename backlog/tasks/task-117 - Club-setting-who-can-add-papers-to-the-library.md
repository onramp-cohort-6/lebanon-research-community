---
id: TASK-117
title: 'Club setting: who can add papers to the library'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-31T08:32:09Z'
updated_date: '2026-12-31T10:13:25Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies: []
priority: medium
type: feature
ordinal: 101000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Today only admins and moderators add papers to a club's library, and the rule is fixed (`@WorkspaceRole('MODERATOR')` in `papers.controller.ts`). Club admins choose. The library stays private to members: this is not publishing.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 In the club's settings an ADMIN chooses: admins and moderators (the default, as today) or all members; anyone else gets 403 (test)
- [ ] #2 With all members allowed, a MEMBER adds a paper by id and uploads a PDF; otherwise both are refused (test)
- [ ] #3 Whether a member can remove a paper they added is decided and tested; removing other people's papers stays with moderators and admins
- [ ] #4 Add paper shows only to people who can use it
- [ ] #5 Existing clubs keep today's rule after the migration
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
