---
id: TASK-16
title: Club ratings and the Bayesian ranking
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:48Z'
updated_date: '2026-12-19T21:15:13Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-13
priority: high
type: feature
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.4 and section 8. score = v/(v+m) x R + m/(v+m) x C, with m = 10. The screens' examples (25 ratings averaging 4.8 score 4.60; one 5.0 scores 4.18) both hold with C = 4.1.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 1 to 5 stars, optional sub-scores and a review; one rating per member per club, editable
- [x] #2 A non-member gets 403; an admin or founder rating their own club gets 403 (tests)
- [x] #3 Unit tests for the formula, including both examples
- [x] #4 The club directory sorts by score; the rating UI runs on the real API
- [x] #5 The score is kept on Workspace (ratingCount, ratingSum, rankScore), updated in the rating's transaction; the platform average C is recomputed nightly (docs/schema-review.md section 6)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
