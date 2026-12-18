---
id: TASK-60
title: Links between organizations
status: To Do
assignee: []
created_date: '2026-12-07T12:53:52Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 60000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
DATABASE_DESIGN.md section 8, links between organizations: a subsidiary under its holding company, or a separately accredited institute under its university. The columns exist on main (Organization.parentId, depth); nothing uses them yet.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A platform admin sets parentId after both organizations' admins agree; the change writes an AuditLog row
- [ ] #2 At most three levels and no cycles: the change locks the organization and checks the new parent (test)
- [ ] #3 The parent's admins get no rights over a child (test)
- [ ] #4 An organization's page lists its child organizations, and a child shows Part of <parent>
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
