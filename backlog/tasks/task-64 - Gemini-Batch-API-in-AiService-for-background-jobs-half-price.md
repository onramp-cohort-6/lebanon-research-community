---
id: TASK-64
title: Gemini Batch API in AiService for background jobs (half price)
status: To Do
assignee: []
created_date: '2026-12-14T09:06:47Z'
labels:
  - ai
milestone: Sprint 3
dependencies:
  - TASK-7
ordinal: 63000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Background AI work that no user watches (the embedding worker, digests, recommendations, cached public summaries) goes through the Gemini Batch API at half the standard price. AiService gets a batch path that still writes one ai_run row per request, priced at the batch rate. Raised by Jihad on task-7.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 AiService submits a batch, polls it, and returns each result to its caller
- [ ] #2 Each request in a batch writes one ai_run row at the batch price (half the standard price)
- [ ] #3 Tests use the fake provider; no test calls the real API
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
