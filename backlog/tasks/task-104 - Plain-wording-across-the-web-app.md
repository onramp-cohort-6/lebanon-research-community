---
id: TASK-104
title: Plain wording across the web app
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-27T14:39:48Z'
updated_date: '2026-12-27T14:40:12Z'
labels:
  - frontend
milestone: m-4
dependencies: []
priority: low
ordinal: 90000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Some screens used slogans, filler badges and small labels that repeat the title, and a few made claims that are not true: Settings advertised the AI tools feature cut in task-63, the login page said clubs meet every week, and the welcome form said everything can be changed in Settings.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Page titles name the page, with no slogan and no label above that repeats it
- [x] #2 Badges that tell the reader nothing are gone: Cached, and No verified entries
- [x] #3 No screen advertises a feature that is cut or promises something the app does not do
- [x] #4 Sign-in, error and not-found messages say what happened and what to do next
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
