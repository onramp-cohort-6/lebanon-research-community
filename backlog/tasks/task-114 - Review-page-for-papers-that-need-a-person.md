---
id: TASK-114
title: Review page for papers that need a person
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-31T08:31:56Z'
updated_date: '2026-12-31T11:04:37Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-113
priority: medium
type: feature
ordinal: 98000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Platform admins get one queue for papers a person must decide on: an unclear author match (task-115), a community paper (task-119, task-120), a report (task-118) or a co-author's objection (task-123). Each source is added by its own task; this one builds the queue, the decision and the record of it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Only a platform admin opens the queue or decides; anyone else gets 403 (test)
- [ ] #2 The queue is oldest first and shows why each paper is there
- [ ] #3 The admin accepts or refuses; a refusal needs a reason, which the submitter sees
- [ ] #4 Each decision is in the audit log with who decided and when (test)
- [ ] #5 Two admins deciding at once: the first decision stands and the second is told (test)
- [ ] #6 The submitter gets a notification, and an email only if they agreed to one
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
