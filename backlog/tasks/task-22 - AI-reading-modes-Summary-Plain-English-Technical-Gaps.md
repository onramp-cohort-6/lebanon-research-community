---
id: TASK-22
title: 'AI reading modes: Summary, Plain English, Technical, Gaps'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:57Z'
updated_date: '2026-12-21T21:27:56Z'
field_updated_at:
  status: '2026-12-21T21:27:56.812Z'
  assignee: '2026-12-21T21:27:56.812Z'
labels:
  - ai
  - backend
  - frontend
milestone: m-2
dependencies:
  - TASK-7
  - TASK-17
  - TASK-20
priority: high
type: feature
ordinal: 22000
workflow_history:
  - at: '2026-12-21T21:27:56Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The core AI feature (PROJECT_CONTEXT.md 4.6). Answers stream over SSE and are cached per paper, mode and prompt version, so the next member gets them at once and at no cost. Paper text is untrusted input, delimited in the prompt. Role and workspace checks run before anything is read.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The four modes stream over SSE
- [ ] #2 Cached per workspace paper, mode and prompt version; the second open comes from the cache (test)
- [ ] #3 The prompt holds only this workspace's paper (test)
- [ ] #4 The four tabs on the paper page run on the real API
- [ ] #5 Each Summary point cites the section it came from
- [ ] #6 Ten members opening a new paper at once cause one model call: a GENERATING row, and the cache key includes the model (docs/schema-review.md section 9) (test)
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
