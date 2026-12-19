---
id: TASK-71
title: Pin the Backlog.md CLI to 1.57.4
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-19T11:58:47Z'
updated_date: '2026-12-19T12:04:12Z'
labels:
  - infra
milestone: m-3
dependencies: []
priority: medium
ordinal: 65000
workflow_history:
  - at: '2026-12-19T11:58:49Z'
    status: To Do
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
npx backlog.md is not a dependency, so it fetches the latest release. 2.0.0 (2026-12-19) appends its own instructions block to AGENTS.md on every command and adds workflow_history and field_updated_at to task files. Pin the CLI so every teammate runs the same version.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 backlog.md 1.57.4 is a root devDependency, so npx backlog.md runs it from node_modules
- [x] #2 npx backlog.md task list --plain and board work on main's task files, including those 2.0.0 wrote, and change no file
- [x] #3 doc-1 How-we-work says the version is pinned and how to upgrade it on purpose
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
