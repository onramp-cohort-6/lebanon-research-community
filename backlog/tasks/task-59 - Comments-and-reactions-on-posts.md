---
id: TASK-59
title: Comments and reactions on posts
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T12:53:51Z'
updated_date: '2026-12-27T19:18:23Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-41
priority: medium
type: feature
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.7; DATABASE_DESIGN.md sections 3 and 10. Saved posts moved to task-108, attachments to task-109. The removed screens (discussion.tsx, post-actions.tsx) are in git before commit dc01218.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Comment on a post and reply to a comment, one level deep
- [x] #2 React with like or congratulate, and undo it; counts are computed per page, not stored on post
- [x] #3 Reacting twice counts once, also when two requests arrive together (test)
- [x] #4 An author can delete their own comment, and nobody else's outside the roles we allow (test)
- [x] #5 Only people who can read a post can read or add its comments and reactions; a non-member gets 404 on a club post (test)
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
