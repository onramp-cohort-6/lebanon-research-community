---
id: TASK-25
title: Topics and subtopics
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:52:01Z'
updated_date: '2026-12-24T11:27:43Z'
field_updated_at:
  status: '2026-12-24T11:27:43.390Z'
  assignee: '2026-12-24T11:27:43.390Z'
labels:
  - backend
  - frontend
milestone: m-2
dependencies:
  - TASK-6
  - TASK-17
priority: medium
type: feature
ordinal: 25000
workflow_history:
  - at: '2026-12-24T11:27:43Z'
    from: To Do
    status: In Progress
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A two-level tag tree. Profiles, clubs and papers are tagged with subtopics, which drive the filters (PROJECT_CONTEXT.md section 2).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Topic and Subtopic seeded with research fields
- [ ] #2 Profiles, clubs and papers can be tagged
- [ ] #3 The filters on the community, clubs and library pages use them
- [ ] #4 A profile shows its interests
- [ ] #5 The create-club and club settings forms can set a club's tags (moved from task-49)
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
