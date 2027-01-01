---
id: TASK-111
title: Search everything public by keyword and by meaning, with Meilisearch
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-27T17:11:51Z'
updated_date: '2026-12-29T06:48:03Z'
labels:
  - backend
  - frontend
  - infra
milestone: m-5
dependencies: []
documentation:
  - docs/search-plan.md
priority: medium
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One search over public papers, people, clubs and institutions that forgives typos and answers while typing. Papers are also found by meaning. PostgreSQL stays the source of truth and the fallback, the query cache is a PostgreSQL table, and club libraries stay in PostgreSQL under row-level security. Step 2 overlaps task-53. Design, steps and risks: docs/search-plan.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The scraper's papers (about 2,850) can be imported and removed with one command each, without duplicates
- [x] #2 Papers (title, abstract, authors), people, clubs and institutions are found with one typo in a name or title
- [x] #3 A paper is found by a description that shares no keyword with it, and exact titles and names still come first
- [x] #4 A repeated search makes no AI call: its vector comes from the PostgreSQL cache, and rows unused for 30 days are deleted (test)
- [x] #5 With the AI down, search answers by keyword; with Meilisearch stopped or not configured, it answers from PostgreSQL (test)
- [x] #6 A change to public data reaches the index in seconds, and none is lost when Redis or Meilisearch is down (test)
- [x] #7 No private draft, note or other club-only text reaches an index, and deleted rows never show in results (test)
- [x] #8 A script rebuilds an index with search still working, and a nightly job repairs differences
- [x] #9 Quality on the real papers and speed on at least 100,000 records are measured against PostgreSQL, with the results in ARCHITECTURE.md
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [x] #7 Approved by a teammate before merge
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Merged in #103 on 2026-12-29 after Raef's approval, with CI green. Not ticked: DoD 6, under about 1,500 changed lines. #103 changed about 5,000 lines (search engine, triggers, scripts, measurements and tests in one PR), so this item was not met.
<!-- SECTION:NOTES:END -->
