---
id: TASK-7
title: AI provider and pgvector switched on
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:37Z'
updated_date: '2026-12-14T08:04:54Z'
labels:
  - ai
  - infra
milestone: m-0
dependencies:
  - TASK-3
priority: high
type: feature
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (AI engineering): provider chosen and documented, AI client configured, keys in .env.example, pgvector enabled. The team picks the provider (cost, quality, one embedding model and one chat model) and writes the reason in the Decision Log. Every AI call goes through one client wrapper, so tests use a fake.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A migration enables the vector extension
- [ ] #2 One AI client in apps/api with an embed call and a streaming chat call; the key is validated in src/config/env.ts and listed in .env.example and turbo.json
- [ ] #3 Tests use a fake provider; no test calls the real API
- [ ] #4 A spend cap is set on the provider account
- [ ] #5 ARCHITECTURE.md names the provider and models, and why
- [ ] #6 The embedding model and its dimension are chosen now, since the dimension is part of the column type; PaperChunk records embeddingModel (docs/schema-review.md section 8)
- [ ] #7 The AiRun table: every model call writes one row (feature, user, workspace, model, prompt version, tokens, cost, latency, status), never the prompt or the response (DATABASE_DESIGN.md sections 1 and 2) (test)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
