---
id: TASK-56
title: 'MCP 2: workspace grants and the lab admin''s block'
status: To Do
assignee: []
created_date: '2026-12-07T12:53:44Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-43
priority: low
type: feature
ordinal: 56000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 9, build order step 2.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The user picks which workspaces a client can see (PUT /me/mcp-clients/:id/workspaces)
- [ ] #2 A workspace admin blocks external AI tools with Workspace.externalAiBlocked (PATCH /workspaces/:id); a block always wins over a grant (test)
- [ ] #3 read_paper and read_notes work on private copies in granted workspaces, showing only what the user sees on the site
- [ ] #4 Isolation e2e: a client granted workspace A cannot reach anything in workspace B (PROJECT_CONTEXT.md section 8)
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
