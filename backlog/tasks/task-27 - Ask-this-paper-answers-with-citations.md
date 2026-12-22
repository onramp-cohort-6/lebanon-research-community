---
id: TASK-27
title: 'Ask this paper: answers with citations'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:03Z'
updated_date: '2026-12-22T19:36:10Z'
field_updated_at:
  status: '2026-12-22T19:36:10.747Z'
  assignee: '2026-12-22T19:36:10.747Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-20
priority: high
type: feature
ordinal: 27000
workflow_history:
  - at: '2026-12-22T19:36:10Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.6 (W4). The question is embedded, the closest chunks of this paper in this workspace are retrieved, and the answer cites them. Chats are stored (PaperChat, ChatMessage, ChatCitation). Design: exact search over this paper's chunks on a btree index, no HNSW needed (docs/schema-review.md section 7); ChatMessage.grounded marks answers with no close passage, labelled No source found.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Answers stream over SSE and cite chunks; clicking a citation highlights the passage
- [ ] #2 Retrieval is filtered by workspaceId and by this paper
- [ ] #3 The answer says so when the paper does not answer the question
- [ ] #4 A chat is visible to its author only (test)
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
