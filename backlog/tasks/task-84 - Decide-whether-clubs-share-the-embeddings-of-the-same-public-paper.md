---
id: TASK-84
title: Decide whether clubs share the embeddings of the same public paper
status: To Do
assignee: []
created_date: '2026-12-21T09:16:38Z'
updated_date: '2026-12-21T09:16:46Z'
labels:
  - backend
milestone: m-5
dependencies:
  - TASK-83
priority: low
type: feature
ordinal: 83000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The same arXiv paper added to 10 clubs is downloaded, chunked and embedded 10 times, once per club, and each club pays. The text of a public paper is public, so its vectors could be computed once and copied into each club's paper_chunk rows (keyed by the chunk fingerprint of the task re-embedding only changed chunks). This touches the rule that embeddings carry the tenant (AGENTS.md, docs/DATABASE_DESIGN.md section 5), so the team decides first. A PDF uploaded by a club is never shared.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The team decides, and a Decision Log line records it, whether vectors of public papers (arXiv, abstracts) may be reused across clubs; if not, this task closes with that decision
- [ ] #2 If yes: a club's copy of a public paper reuses vectors already computed for the same text and model, still stored as its own paper_chunk rows with its workspace_id
- [ ] #3 If yes: an uploaded PDF's chunks are never reused in another club (isolation test)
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
