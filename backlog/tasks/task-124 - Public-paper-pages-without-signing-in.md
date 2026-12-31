---
id: TASK-124
title: Public paper pages without signing in
status: To Do
assignee: []
created_date: '2026-12-31T08:32:40Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-113
priority: low
type: feature
ordinal: 108000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Today every paper page needs an account, so search engines and visitors see nothing. Only if the team says yes in task-113.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A visitor sees the title, authors, abstract, label and link to the original
- [ ] #2 Clubs, reading lists, AI and everything about other users stays behind sign-in (test)
- [ ] #3 The public route has a rate limit per IP
- [ ] #4 The page has a title, description and citation tags that search engines and Google Scholar read
- [ ] #5 Papers that are hidden or not accepted are not found (test)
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
