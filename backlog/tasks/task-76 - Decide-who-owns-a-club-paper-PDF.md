---
id: TASK-76
title: Decide who owns a club's paper PDF when its uploader's account goes
status: To Do
assignee: []
created_date: '2026-12-20T11:00:00Z'
labels:
  - library
milestone: m-5
dependencies:
  - TASK-17
  - TASK-61
ordinal: 76000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
stored_file.owner_id cascades on user delete, but workspace_paper_pdf_file_fkey is NoAction, so deleting a user who uploaded a draft's PDF is refused. Nothing deletes accounts yet (only db:demo -- remove, and demo people do not upload). Decide whether the club owns the PDF (owner_id SET NULL for PAPER_PDF) before account deletion or retention (task-61) exists. From Mohamad's review of task-17 (PR #31, point 9).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The decision is in the Decision Log in ARCHITECTURE.md
- [ ] #2 Deleting a user who uploaded a club PDF works as decided, with a test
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
