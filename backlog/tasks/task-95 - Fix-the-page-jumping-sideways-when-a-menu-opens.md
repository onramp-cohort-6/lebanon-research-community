---
id: TASK-95
title: Fix the page jumping sideways when a menu opens
status: Done
assignee:
  - '@RaefKrayem'
created_date: '2026-12-26T08:41:36Z'
updated_date: '2026-12-26T08:42:16Z'
labels:
  - frontend
milestone: m-4
dependencies: []
priority: low
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Opening the account menu, a dropdown or a pop-up window made the whole page jump sideways for a moment. Radix hides the page's scrollbar and pads the body for it, and globals.css sets overflow-x on html, so the scrollbar stayed while the padding was still added. Found by clicking through the app.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Opening and closing the account menu moves nothing on the page
- [x] #2 The same holds for dropdowns and pop-up windows on a page with a scrollbar
- [x] #3 The page behind a pop-up window still does not scroll with the wheel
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
