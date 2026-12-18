---
id: TASK-59
title: Post comments, reactions, saves and attachments
status: To Do
assignee: []
created_date: '2026-12-07T12:53:51Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-41
priority: low
type: feature
ordinal: 59000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.7; DATABASE_DESIGN.md sections 10 and 11.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Threaded comments
- [ ] #2 React with like or congratulate; counts computed per page, not stored on post
- [ ] #3 Save a post; my saved posts, newest first, on the library page
- [ ] #4 Attach one paper, session or achievement; a public post attaches only public papers (test)
- [ ] #5 Up to four files per post (PostAttachment, purpose POST_ATTACHMENT), readable by whoever can read the post (test)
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
