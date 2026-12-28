---
id: TASK-41
title: 'Feed and posts: create, visibility, the feed page'
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:52:24Z'
updated_date: '2026-12-27T18:06:18Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies: []
priority: medium
type: feature
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.7; tables, CHECK constraints and the feed query in DATABASE_DESIGN.md sections 3 and 10. Comments and reactions are task-59, saved posts task-108, attachments task-109. The removed screens (post-composer.tsx, post-card.tsx, posts/[id]) are in git before commit dc01218. Large: split it into two PRs, the API then the screens.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Posts in six categories: announcement, call for papers, event or session, lab or job opening, achievement, discussion
- [ ] #2 Visibility PUBLIC or WORKSPACE; a workspace post returns 404 to non-members and has no share action (test)
- [ ] #3 An organization admin posts as the organization (as a unit too, with task-45)
- [x] #4 The feed pages with a (created_at, id) cursor over two partial indexes, never OFFSET; no counter columns on post
- [x] #5 Filters by category, club, institution, visibility, date and author
- [ ] #6 The CHECK constraints in DATABASE_DESIGN.md section 10: one author, workspace posts need a workspace, at most one attachment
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
