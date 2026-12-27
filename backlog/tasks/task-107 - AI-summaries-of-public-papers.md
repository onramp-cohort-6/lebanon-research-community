---
id: TASK-107
title: AI summaries of public papers
status: To Do
assignee: []
created_date: '2026-12-27T15:46:54Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-50
priority: medium
type: feature
ordinal: 93000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from task-53. On a public paper's page, a signed-in user reads an AI explanation without adding the paper to a club. The catalog holds only the title and abstract, so the page says what the summary is based on. Cached in PublicPaperSummary (DATABASE_DESIGN.md section 2), separate from the clubs' own summaries. The removed screen, components/public-paper-ai.tsx, is in git before commit dc01218.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The public paper page offers an AI summary, marked as AI and as based on the abstract only
- [ ] #2 Which reading modes make sense from an abstract alone is decided and written in the Decision Log
- [ ] #3 One summary per paper, mode and prompt version, generated once and shared by all readers (test)
- [ ] #4 A paper with no abstract shows why there is no summary, and makes no AI call (test)
- [ ] #5 Only public catalog data goes into the prompt, never a club's PDF, text or notes (test)
- [ ] #6 Under the AI rate limit per user; a failed call shows an error and saves nothing (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->
