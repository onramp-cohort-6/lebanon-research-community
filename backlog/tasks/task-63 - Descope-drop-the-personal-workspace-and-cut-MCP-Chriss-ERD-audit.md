---
id: TASK-63
title: 'Descope: drop the personal workspace and cut MCP (Chris''s ERD audit)'
status: In Progress
assignee:
  - '@jihadftouny'
created_date: '2026-12-13T12:22:54Z'
updated_date: '2026-12-13T12:36:10Z'
labels:
  - backend
  - database
milestone: m-0
dependencies: []
priority: high
ordinal: 63000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Chris's ERD audit (group channel, Dec 12) asks the team not to overscope. Decided Dec 13 (Jihad): (1) drop the PERSONAL workspace kind, since reading lists (task-33, user-scoped per the Dec 5 Decision Log) already give each user their own list of papers; the proposal's private library and AI live in clubs and labs; (2) cut MCP from scope: drop Workspace.externalAiBlocked and archive the MCP tasks (43, 56, 57, 58); a later migration can add the column back if MCP returns. Kept from the audit: the lab unit link, and clubs may name an institution.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A migration removes kind PERSONAL, personal_user_id and its key, relation and two checks, and external_ai_blocked; migrate diff prints an empty migration
- [x] #2 Finishing /welcome no longer creates a workspace; its unit and e2e tests updated
- [x] #3 Database tests prove PERSONAL is refused and the remaining workspace rules still hold
- [x] #4 Contracts, web mock data and seeders have no PERSONAL kind; lint, types and build green
- [x] #5 PROJECT_CONTEXT, ARCHITECTURE (Decision Log), DATABASE_DESIGN, ER_DIAGRAM and AGENTS.md describe no personal workspace and MCP as cut
- [x] #6 MCP tasks 43, 56, 57, 58 archived; task-6 wording updated (task-33 was already user-scoped)
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 400 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->
