---
id: TASK-80
title: >-
  Refresh an indexed paper: re-index on demand, replace its PDF, pin the arXiv
  version
status: To Do
assignee: []
created_date: '2026-12-21T09:16:09Z'
updated_date: '2026-12-23T06:56:06Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-81
priority: medium
type: feature
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Today a paper can be re-indexed only after its indexing failed (PapersService.reindex refuses any other state), and its PDF cannot be replaced. A club whose paper has a better PDF, a new arXiv version, or text indexed under older rules has no way to refresh it. arXiv ids are stored without a version, so a later re-index may fetch a different version than the one the club added, without saying so (found reviewing main on 2026-12-21).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A moderator or admin can re-index an INDEXED paper, not only a FAILED one; a member can still retry only a FAILED one
- [ ] #2 A moderator or admin can replace a paper's PDF through FilesService; the new PDF starts a new indexing run and the old file is cleaned up
- [ ] #3 Indexing records which arXiv version it read (e.g. 1706.03762v7), and the reader shows it; a re-index of an arXiv paper uses the latest version only when asked to
- [ ] #4 Re-indexing is rate limited per club, so it cannot spend the club's AI calls in a loop
- [ ] #5 Tests: an INDEXED paper re-indexes for a moderator and is refused for a member; a replaced PDF is indexed and the old one removed
- [ ] #6 Saved AI answers (paper_summary, task-22) belong to the text they were made from: a new indexing run (a re-index, a replaced PDF, or a replay of a run whose job was not acknowledged, which rewrites readerText) makes them stale, so the next open generates again from the new text; a test covers each case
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
