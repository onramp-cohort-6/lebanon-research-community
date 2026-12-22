---
id: TASK-75
title: Clean up paper PDFs no paper points at
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-20T11:00:00Z'
updated_date: '2026-12-22T20:07:59Z'
field_updated_at:
  status: '2026-12-22T20:07:59.473Z'
  assignee: '2026-12-22T20:07:59.473Z'
labels:
  - library
milestone: m-2
dependencies:
  - TASK-17
ordinal: 75000
workflow_history:
  - at: '2026-12-22T20:07:59Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
If storage.delete throws while a draft is removed, the draft row is already gone and cleanupAbandoned only picks PENDING files and unused avatars, so the READY PDF stays forever. Extend the cleanup to READY PAPER_PDF files that no workspace_paper points at (after a grace period). From Mohamad's review of task-17 (PR #31, point 8).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 cleanupAbandoned also removes READY PAPER_PDF files with no workspace_paper, older than a grace period
- [ ] #2 A PDF still attached to a paper, or just uploaded, is never removed
- [ ] #3 A unit test covers both cases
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
