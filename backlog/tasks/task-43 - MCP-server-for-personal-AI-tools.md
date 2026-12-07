---
id: TASK-43
title: MCP server for personal AI tools
status: To Do
assignee: []
created_date: '2026-12-07T11:52:26Z'
labels:
  - ai
  - infra
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 43000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.9 and DATABASE_DESIGN.md section 9.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 OAuth sign-in, tokens stored only as hashes
- [ ] #2 Every tool call checked against role and workspace, and audited
- [ ] #3 A lab admin can block external AI tools for the workspace
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
