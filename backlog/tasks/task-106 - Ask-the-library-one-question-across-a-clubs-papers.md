---
id: TASK-106
title: 'Ask the library: one question across a club''s papers'
status: To Do
assignee: []
created_date: '2026-12-27T15:46:28Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-3
dependencies:
  - TASK-27
  - TASK-105
priority: high
type: feature
ordinal: 92000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Split from task-46. A member asks one question and gets an answer from all the club's indexed papers, each point linked to its paper and section. The tables are ready: PaperChat.scope already allows LIBRARY, and each ChatCitation names its own paper (DATABASE_DESIGN.md, ChatCitation). Reuse the prompts, parsing, memory and hourly limit of Ask this paper (apps/api/src/papers/ask). The removed screen, components/ai/library-ask.tsx, is in git before commit dc01218.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A member asks a question on the club page, and the answer streams in
- [ ] #2 Each point links to the paper and paragraph it comes from; an answer can cite several papers
- [ ] #3 When no paper covers the question, the answer says so instead of guessing (test)
- [ ] #4 Questions count toward the 20 an hour per member and club, shared with Ask this paper, and the club's monthly AI limit; a failed answer gives the question back (test)
- [ ] #5 A member sees only their own library chats, and can reopen or delete them (test)
- [ ] #6 Isolation test: another club's passages never reach the prompt, the answer or the citations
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
