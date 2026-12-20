---
id: TASK-20
title: 'Embedding worker: extract, chunk, embed, store per workspace'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:54Z'
updated_date: '2026-12-20T12:45:42Z'
labels:
  - ai
  - infra
milestone: m-2
dependencies:
  - TASK-7
  - TASK-17
priority: high
type: feature
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.6, how indexing works. A BullMQ job extracts the text, splits it into chunks, embeds them and stores PaperChunk rows with workspaceId and the vector. The guide: embeddings carry the tenant, and jobs carry the tenant context.

**Review first (decided in task-17, Dec 18):** an uploaded PDF with no DOI shows "Untitled" until this job reads its title from the PDF. Decide here how the title is read (the PDF's own metadata, its first page, or AI through AiService), or go back to asking for the title in the add dialog. See the Decision Log in ARCHITECTURE.md.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The job carries workspaceId and sets the same scope before it touches data
- [x] #2 PaperChunk holds workspaceId, the text, its position in the paper and the vector, with a vector index
- [ ] #3 The paper shows Indexing n of total, Indexed, or Indexing failed with the reason and a Retry button
- [x] #4 Failed jobs retry, then go to a dead-letter queue
- [x] #5 Tests run with the fake provider
- [ ] #6 The reader's text endpoint (GET /workspaces/:wid/papers/:pid/text) serves the extracted text with passage positions, so citations can highlight them
- [ ] #7 The Retry button calls POST /workspaces/:wid/papers/:pid/reindex, which requeues the job inside the paper's workspace (test)
- [x] #8 PaperChunk.embedding is vector(1536) and every chunk records embeddingModel, both from apps/api/src/ai/ai.constants.ts (EMBEDDING_DIMENSIONS, EMBEDDING_MODEL), so a model change re-embeds only stale rows (task-7, docs/schema-review.md section 8)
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
