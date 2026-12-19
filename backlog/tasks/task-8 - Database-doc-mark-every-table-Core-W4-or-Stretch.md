---
id: TASK-8
title: 'Database doc: mark every table Core, W4 or Stretch'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-07T11:51:38Z'
updated_date: '2026-12-19T11:59:01Z'
labels:
  - docs
milestone: m-0
dependencies: []
priority: medium
type: docs
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Architecture is 15% of the grade, marked on adherence: the doc must match what we build. DATABASE_DESIGN.md describes 52 tables; main has 9. Mark each table with its phase (PROJECT_CONTEXT.md section 9) so reviewers see the model we build, not the wish list. Nested units and scoped unit admins move to Stretch. The move-a-unit endpoint is dropped: two moves at once can make a loop, and a move can push children past the depth limit.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Every table in DATABASE_DESIGN.md is marked Core, W4 or Stretch
- [ ] #2 The Core ER diagram shows only Core tables
- [ ] #3 The move-a-unit endpoint is removed from the doc
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Approved by a teammate before merge
<!-- DOD:END -->
