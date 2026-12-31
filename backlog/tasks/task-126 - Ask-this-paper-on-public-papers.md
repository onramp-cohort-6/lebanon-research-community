---
id: TASK-126
title: Ask this paper on public papers
status: To Do
assignee: []
created_date: '2026-12-31T08:32:48Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-125
priority: low
type: feature
ordinal: 110000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Ask this paper works only inside clubs. A signed-in user asks questions about a public paper, with citations. Summaries are task-107, which works from the abstract; when the full text is there, they can use it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A signed-in user asks about a public paper and gets an answer with citations to its passages
- [ ] #2 Only that paper's public text goes into the prompt, never a club's copy, notes or chats (test)
- [ ] #3 A chat is visible to its author only (test)
- [ ] #4 A paper with only an abstract says so instead of answering from it as if it were the full text
- [ ] #5 Under the AI rate limit per user; a failed call does not count (test)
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
