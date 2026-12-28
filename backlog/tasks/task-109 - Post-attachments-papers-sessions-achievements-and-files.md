---
id: TASK-109
title: 'Post attachments: papers, sessions, achievements and files'
status: To Do
assignee: []
created_date: '2026-12-27T15:47:49Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-41
priority: low
type: feature
ordinal: 95000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from task-59, which now covers comments and reactions only. Not planned for now. DATABASE_DESIGN.md sections 10 and 11.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Attach one paper, session or achievement; a public post attaches only public papers (test)
- [ ] #2 Up to four files per post (PostAttachment, purpose POST_ATTACHMENT), readable by whoever can read the post (test)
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
