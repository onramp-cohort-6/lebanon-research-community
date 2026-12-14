---
id: TASK-43
title: 'MCP 1: sign-in, settings page, public search and read'
status: To Do
assignee: []
created_date: '2026-12-07T11:52:26Z'
updated_date: '2026-12-07T12:53:43Z'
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
PROJECT_CONTEXT.md 4.9; the plan and build order are in DATABASE_DESIGN.md section 9 (this is step 1). An mcp module in the API serves POST /mcp over Streamable HTTP with the official TypeScript SDK; tools call the same services as the REST API, so tenant filters exist once. Check the SDK and the auth flow against the current MCP specification first.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 OAuth with dynamic client registration and PKCE; codes single use, 60 seconds, in Redis; tokens stored only as SHA-256 hashes in private.McpToken; refresh tokens rotate
- [ ] #2 An AI tools settings page: GET /me/mcp-clients, PATCH /me/mcp-clients/:id/tools switches tools, DELETE /me/mcp-clients/:id revokes the client and every token at once
- [ ] #3 An expired or revoked token gets 401 with WWW-Authenticate, and the site shows the expired sign-in state
- [ ] #4 search_papers and read_paper work on public papers
- [ ] #5 60 calls a minute per client; over it, 429 with Retry-After (test)
- [ ] #6 Every call writes one AuditLog row (client, tool, workspace, status, duration), never the arguments or results (test)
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
