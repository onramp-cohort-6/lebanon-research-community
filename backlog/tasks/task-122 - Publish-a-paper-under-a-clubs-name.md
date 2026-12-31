---
id: TASK-122
title: Publish a paper under a club's name
status: To Do
assignee: []
created_date: '2026-12-31T08:32:31Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-115
  - TASK-117
  - TASK-119
priority: medium
type: feature
ordinal: 106000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A paper can show a club's name next to its author, and the club's admins set the rules. A club can be stricter than the website, never looser, and cannot stop anyone publishing on their own profile. The club decides first, then the website's checks run.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An ADMIN chooses who can publish under the club's name: nobody, admins and moderators (default), chosen members, or all members (test for each)
- [ ] #2 An ADMIN chooses when a member's paper needs approval: always (default), first paper only, or never (test for each)
- [ ] #3 Admins and moderators approve or refuse with a reason; nobody approves their own paper when approval is needed (test)
- [ ] #4 If the club refuses, the author can still publish on their own profile
- [ ] #5 New settings apply to new papers only (test)
- [ ] #6 An ADMIN can remove the club's name from a paper; the paper stays on its author's profile (test)
- [ ] #7 A private draft becomes public only when its author chooses, and none of the club's notes, chats or ratings go with it (test)
- [ ] #8 What happens to the club's name on a paper when its author leaves the club is decided and tested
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
