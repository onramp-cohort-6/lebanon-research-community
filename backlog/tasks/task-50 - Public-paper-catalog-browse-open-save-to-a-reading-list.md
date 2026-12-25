---
id: TASK-50
title: 'Public paper catalog: browse, open, save to a reading list'
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T12:41:06Z'
updated_date: '2026-12-25T06:37:16Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-17
  - TASK-33
priority: medium
type: feature
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Papers page, the paper page and the papers part of the search page call GET /papers, GET /papers/:id and PUT /papers/:id/collections (coverage audit, Dec 7). The catalog is every public Paper row: a paper added to a club by DOI or arXiv is public metadata; private drafts never appear. Search here is keyword search; search by meaning stays inside a workspace (guide: embeddings carry the tenant).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Browse and filter public papers by topic, with keyword search over title and abstract
- [ ] #2 A paper page shows public metadata only; private drafts and workspace data never appear (test)
- [ ] #3 Save a paper into one of my reading lists
- [ ] #4 The search page's paper results use keyword search until task-53 is decided
- [ ] #5 Each card shows its one-sentence plain-English takeaway and the citation count when known (Paper.takeaway, citationCount, DATABASE_DESIGN.md section 3); this task decides where the takeaway comes from (AI when the paper is added, or the seed)
- [ ] #6 New public papers are tagged with 1–3 subtopics from the fixed list when their details are looked up (Gemini, public title and abstract only)
- [ ] #7 The Papers page and the club library filter by topic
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

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Three pull requests: 1) API: GET /papers and GET /papers/:id on real data, search column, takeaway and citation count columns; 2) screens: Papers, paper page and search on the real API, topic filter in the club library, mock routes removed; 3) AI: 1-3 subtopics and the takeaway for new papers at lookup.
<!-- SECTION:PLAN:END -->
