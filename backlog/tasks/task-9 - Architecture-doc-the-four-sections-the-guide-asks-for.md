---
id: TASK-9
title: 'Architecture doc: the four sections the guide asks for'
status: To Do
assignee: []
created_date: '2026-12-07T11:51:39Z'
labels:
  - docs
milestone: m-0
dependencies: []
priority: medium
type: docs
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The guide's architecture document needs: an ERD of all domain models with the tenant model; a full API contract (method, path, request body and response shape for every endpoint); the AI integration (what it does, where it sits, why, which provider); data privacy (what leaves to third-party models and how tenant data is protected). Set up the sections now; every feature PR then adds its own endpoints (Definition of Done).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 ARCHITECTURE.md has the four sections
- [ ] #2 Every endpoint already on main is in the API contract table
- [ ] #3 Data privacy lists what we send to the AI provider and what we never send
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 Approved by a teammate before merge
<!-- DOD:END -->
