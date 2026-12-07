---
id: TASK-57
title: 'MCP 3: analyze_pdf, find_authors, explore_codebase'
status: To Do
assignee: []
created_date: '2026-12-07T12:53:46Z'
labels:
  - backend
  - ai
milestone: m-5
dependencies:
  - TASK-56
priority: low
type: feature
ordinal: 57000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 9, build order step 3.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 analyze_pdf writes AiRun and counts toward the AI quota
- [ ] #2 find_authors returns public profile fields and verified achievements only
- [ ] #3 explore_codebase reads only the public repository linked to a paper
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
