---
id: TASK-31
title: Paper notes and the pinned critique
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:52:08Z'
updated_date: '2026-12-23T12:20:02Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-17
priority: medium
type: feature
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.5: threaded notes on a paper, private or visible to the workspace, optionally anchored to a passage; at most one pinned critique per paper.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Create, reply to, edit and delete notes; a private note is visible to its author only (test)
- [ ] #2 One pinned critique per paper; only a MODERATOR or ADMIN pins
- [ ] #3 The notes panel on the paper page runs on the real API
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
