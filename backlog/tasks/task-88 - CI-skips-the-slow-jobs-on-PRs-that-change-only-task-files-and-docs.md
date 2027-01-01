---
id: TASK-88
title: CI skips the slow jobs on PRs that change only task files and docs
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-21T15:01:19Z'
updated_date: '2026-12-21T15:02:19Z'
labels:
  - infra
milestone: m-4
dependencies: []
priority: medium
type: feature
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Every PR runs the full CI: lint, types, unit, e2e, build, both Docker images, migrations, the README quick start and the audit, about 10 minutes of runners each push. A PR that only adds a backlog task or edits docs (such as #57 to #60) cannot break any of them. Skip them for such PRs, keep format (Prettier checks Markdown) and the PR rules, and keep ci-passed a safe single gate.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A first CI job lists the PR's changed files; a PR whose files are all under backlog/, docs/, .agents/, .claude/ or Markdown files (except the root README.md, which the quick start follows) is docs-only
- [ ] #2 On a docs-only PR, lint, types, unit, e2e, build, quick-start, migrations, docker and dependency-audit are skipped; format still runs, and pr-rules.yml is unchanged
- [ ] #3 Any other PR, and every push to main, runs every job as before
- [ ] #4 ci-passed fails when a job fails or is cancelled, and when a job was skipped on a PR that is not docs-only, so it stays the one check a ruleset needs
- [ ] #5 AGENTS.md, README.md and doc-1 (How we work) say which PRs skip which jobs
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
