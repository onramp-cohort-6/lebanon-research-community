---
id: TASK-61
title: Retention jobs
status: To Do
assignee: []
created_date: '2026-12-07T12:53:54Z'
labels:
  - backend
  - infra
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 61000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 10, growth and retention. BullMQ job schedulers that delete in batches of 1,000, so no long transaction holds back vacuum.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 ai_run and audit_log rows older than 24 months are deleted
- [ ] #2 Read notifications older than 90 days are deleted
- [ ] #3 feed_digest rows older than 90 days, and MCP tokens 7 days after expiry or revocation, are deleted
- [ ] #4 Each job logs how many rows it deleted (test)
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
