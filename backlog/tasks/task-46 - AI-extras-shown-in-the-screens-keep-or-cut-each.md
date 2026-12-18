---
id: TASK-46
title: 'AI extras shown in the screens: keep or cut each'
status: To Do
assignee: []
created_date: '2026-12-07T11:52:30Z'
updated_date: '2026-12-07T13:19:41Z'
labels:
  - ai
  - frontend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The screens and contracts include AI features the spec does not list: post assist, tag suggestions, feed digest, collaborator suggestions, session prep, key terms, library-wide ask, achievement extract. Each is taken only when no Core task is ready, or cut (task-2). Their tables and rules: DATABASE_DESIGN.md sections 1 to 4 (SessionPrep, FeedDigest, CollaboratorSuggestion, PostTopic, ResearcherProfile.embedding, PaperChat.scope for the library chat; CV text never stored).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Each extra is either built with tests or removed from the screens and contracts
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
