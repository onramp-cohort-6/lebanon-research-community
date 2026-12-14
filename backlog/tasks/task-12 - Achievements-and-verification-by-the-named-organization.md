---
id: TASK-12
title: Achievements and verification by the named organization
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-07T11:51:43Z'
updated_date: '2026-12-14T08:15:34Z'
labels:
  - backend
  - frontend
milestone: m-1
dependencies:
  - TASK-3
priority: high
type: feature
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
PROJECT_CONTEXT.md 4.2. Status flow: SELF_REPORTED, PENDING, then VERIFIED or REJECTED with a reason. Only an admin of the named organization verifies (OrganizationAdmin exists). Needs only the Workspace table (task-3), because AuditLog carries a workspace key; not the rest of the tenant work.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Log an achievement with its type, a DOI or URL, and the organization
- [ ] #2 A verification queue for that organization's admins
- [ ] #3 Verify, or reject with a reason; an admin of another organization gets 403 (test)
- [ ] #4 State machine tests for every allowed and refused move
- [ ] #5 CHECK unitId IS NULL OR organizationId IS NOT NULL on Achievement
- [ ] #6 The profile shows Verified by the organization; the achievements and verification pages run on the real API
- [ ] #7 The AuditLog table; every verify or reject decision writes a row (DATABASE_DESIGN.md section 4)
- [ ] #8 The queue lists waiting entries oldest first and keeps a history of who decided and when (reviewedById, reviewedAt)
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
