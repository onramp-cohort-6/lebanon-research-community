---
id: TASK-54
title: Labs created by organization admins
status: To Do
assignee: []
created_date: '2026-12-07T12:41:12Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md section 2: a lab belongs to an Organization and may belong to one of its units. In Core, labs come from the seed; no screen creates one (coverage audit, Dec 7).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 An admin of an organization creates a lab under it; anyone else gets 403 (test)
- [ ] #2 The new lab's creator becomes its ADMIN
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
