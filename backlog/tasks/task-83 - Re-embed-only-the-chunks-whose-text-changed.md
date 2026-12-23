---
id: TASK-83
title: Re-embed only the chunks whose text changed
status: To Do
assignee: []
created_date: '2026-12-21T09:16:36Z'
updated_date: '2026-12-21T09:16:46Z'
labels:
  - backend
milestone: m-5
dependencies:
  - TASK-81
priority: low
type: feature
ordinal: 82000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A re-index embeds every chunk again, so a small fix to a PDF, or a heuristic change that moves only a few chunks, costs as much as the first index. A fingerprint of each chunk's text lets a re-index copy the vector of an unchanged chunk from the run before. Builds on task-81 (two runs side by side).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each chunk stores a SHA-256 of its text together with the embedding model
- [ ] #2 A new run reuses the vector of a chunk of the same paper whose fingerprint and model match, and embeds only the others
- [ ] #3 The log and ai_run show how many chunks were reused and how many embedded
- [ ] #4 Tests: re-indexing the same text embeds nothing; changing one paragraph embeds only the chunks it touches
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
