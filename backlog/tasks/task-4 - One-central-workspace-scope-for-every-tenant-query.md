---
id: TASK-4
title: One central workspace scope for every tenant query
status: In Progress
assignee:
  - '@RaefKrayem'
created_date: '2026-12-07T11:51:33Z'
updated_date: '2026-12-18T16:27:59Z'
labels:
  - backend
milestone: m-0
dependencies:
  - TASK-3
priority: high
type: feature
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The guide: the active tenant is resolved server-side on every request, and queries are filtered in one central place, not left to each handler to remember. A guard reads the workspace from the route (/workspaces/:workspaceId/...), checks the caller's Membership and hands the service the workspace and the role. A scoped Prisma helper (client extension or repository) adds the workspaceId filter, so a service cannot forget it.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A non-member gets 404, so the resource's existence is not revealed (PROJECT_CONTEXT.md section 12)
- [ ] #2 A member with too low a role gets 403, through a role decorator such as @WorkspaceRole('ADMIN')
- [ ] #3 Services reach tenant tables only through the scoped helper
- [ ] #4 Unit tests for member, non-member and wrong role
- [ ] #5 AGENTS.md explains the pattern in a few lines
- [ ] #6 The scoped helper is one Prisma client extension, forWorkspace(workspaceId, userId), that runs the request in a transaction and sets app.workspace_id, ready for RLS (docs/schema-review.md section 1)
- [ ] #7 AGENTS.md also says derived private tables (paper ratings, summaries, notes, chat messages and citations) carry workspaceId, so every policy is a plain column check (docs/schema-review.md section 3)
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
