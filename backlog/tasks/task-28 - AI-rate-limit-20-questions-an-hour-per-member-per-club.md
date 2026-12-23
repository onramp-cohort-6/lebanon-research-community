---
id: TASK-28
title: 'AI rate limit: 20 questions an hour per member per club'
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:52:05Z'
updated_date: '2026-12-23T19:46:45Z'
labels:
  - backend
  - infra
milestone: m-3
dependencies:
  - TASK-27
priority: high
type: feature
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.6 (limits) and 4.10 (errors). Counted in Redis; a failed try does not count.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The 21st question in an hour gets 429 with when to ask again
- [ ] #2 A failed AI call does not count (test)
- [ ] #3 Cached summaries still open at the limit
- [ ] #4 The UI shows the message
- [ ] #5 The AI usage endpoint (GET /workspaces/:wid/ai/usage) shows the club's model calls this month against its quota (Workspace.aiMonthlyLimit, default 1000), counted from AiRun rows
- [ ] #6 Each answer returns the questions left this hour (remainingQuestions), counted in Redis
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
