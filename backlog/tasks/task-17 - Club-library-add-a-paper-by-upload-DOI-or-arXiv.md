---
id: TASK-17
title: 'Club library: add a paper by upload, DOI or arXiv'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:50Z'
updated_date: '2026-12-18T19:20:00Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-4
priority: high
type: feature
ordinal: 17000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.5. Paper is the catalog entry; WorkspacePaper is the workspace's private copy (file, full text, index status). Uploads go through FilesService (AGENTS.md: never file bytes in the API). Adding a paper queues the indexing job, a stub until task-20.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Paper, PaperAuthor and WorkspacePaper tables
- [ ] #2 Add a paper by PDF upload, by DOI or by arXiv ID, with its metadata looked up
- [ ] #3 A private draft is visible only in its own workspace (test)
- [ ] #4 The library page and the paper page run on the real API
- [ ] #5 Adding a paper queues an indexing job that carries workspaceId
- [ ] #6 Only a MODERATOR or ADMIN adds, edits or removes a paper; a MEMBER gets 403 (test)
- [ ] #7 One DOI or arXiv id is one Paper row, shared by every workspace that adds it; DOIs lower-cased, arXiv ids without a version (docs/schema-review.md section 10) (test)
- [ ] #8 The PDF is a StoredFile with purpose PAPER_PDF and the paper's workspaceId; GET /files/:id/content serves it only to that workspace's members (test)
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
