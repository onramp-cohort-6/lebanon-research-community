---
id: TASK-47
title: Deployment pipeline and a live deployment (bonus)
status: To Do
assignee: []
created_date: '2026-12-07T11:52:31Z'
updated_date: '2026-12-07T12:53:56Z'
labels:
  - infra
milestone: m-5
dependencies: []
priority: low
type: chore
ordinal: 47000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Guide (DevOps): optional bonus.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A pipeline deploys main
- [ ] #2 The live URL is in the README
- [ ] #3 A real email provider replaces Mailpit in production (the TODO in apps/api/src/mail/mail.service.ts)
- [ ] #4 Files on Cloudflare R2, as DATABASE_DESIGN.md section 11 describes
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
