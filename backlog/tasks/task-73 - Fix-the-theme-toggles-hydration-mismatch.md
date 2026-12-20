---
id: TASK-73
title: Fix the theme toggle's hydration mismatch
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-19T20:19:04Z'
updated_date: '2026-12-20T15:27:08Z'
field_updated_at:
  status: '2026-12-20T15:23:10.972Z'
  content: '2026-12-20T15:27:08.061Z'
labels:
  - frontend
milestone: m-3
dependencies: []
priority: low
type: bug
ordinal: 67000
workflow_history:
  - at: '2026-12-19T20:19:06Z'
    status: In Progress
  - at: '2026-12-19T20:19:41Z'
    checked: {ac: [1, 3]}
  - at: '2026-12-20T15:23:10Z'
    from: In Progress
    status: Done
    checked: {ac: [2], dod: [1, 7]}
  - at: '2026-12-20T15:27:08Z'
    checked: {dod: [8]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The theme button's aria-label depended on resolvedTheme, which next-themes only knows in the browser. The server rendered 'Switch to dark mode', a dark-mode browser rendered 'Switch to light mode', and React logged a hydration mismatch on every page with the button (seen on /login). React does not patch the attribute, so screen readers kept the wrong label.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The theme button renders the same HTML on the server and in the browser, in light and dark mode
- [x] #2 No hydration mismatch is logged on /login with dark mode saved
- [x] #3 The button still switches the theme and shows the sun or moon icon for the current theme
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [x] #8 Approved by a teammate before merge
<!-- DOD:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The theme button's aria-label is fixed ('Toggle dark mode'), so the server and the browser render the same HTML. Checked with Playwright on /login: dark mode saved, light mode saved and OS dark all hydrate with no error, and the button still switches the theme and its icon; the same check fails on the old code. DoD #2-#6 do not apply (no business logic, query, contract, mock route or endpoint).
<!-- SECTION:FINAL_SUMMARY:END -->
