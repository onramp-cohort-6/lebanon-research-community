---
id: TASK-17
title: 'Club library: add a paper by upload, DOI or arXiv'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:50Z'
updated_date: '2026-12-18T21:30:00Z'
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

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Decided Dec 18 (Decision Log in ARCHITECTURE.md): details looked up in the background; a PDF draft is Untitled until task-20 reads its title (task-20 reviews it); a paper PDF carries its workspace and opens only for members; the same paper twice in one library is 409. The reader's text stays empty until task-20; the fixture clubs keep their fake library in mock mode, real clubs use the API.
<!-- SECTION:NOTES:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Paper, PaperAuthor and WorkspacePaper tables
- [x] #2 Add a paper by PDF upload, by DOI or by arXiv ID, with its metadata looked up
- [x] #3 A private draft is visible only in its own workspace (test)
- [x] #4 The library page and the paper page run on the real API
- [x] #5 Adding a paper queues an indexing job that carries workspaceId
- [x] #6 Only a MODERATOR or ADMIN adds, edits or removes a paper; a MEMBER gets 403 (test)
- [x] #7 One DOI or arXiv id is one Paper row, shared by every workspace that adds it; DOIs lower-cased, arXiv ids without a version (docs/schema-review.md section 10) (test)
- [x] #8 The PDF is a StoredFile with purpose PAPER_PDF and the paper's workspaceId; GET /files/:id/content serves it only to that workspace's members (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
