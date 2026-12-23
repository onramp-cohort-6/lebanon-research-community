---
id: TASK-86
title: Monitoring with Prometheus and Grafana (local, optional profile)
status: To Do
assignee: []
created_date: '2026-12-21T14:57:54Z'
updated_date: '2026-12-23T06:56:59Z'
labels:
  - backend
  - infra
milestone: m-5
dependencies: []
priority: low
type: feature
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Show the app's health and cost on a dashboard and alert on failures, runnable on a laptop for the demo. Today the API logs well (request IDs, a 'failed for good' line per exhausted job) but nothing collects metrics or raises an alert. Do it after the pass-bar AI features (task-21, task-22, task-27); the rubric does not grade monitoring. Keep it small: about 1 to 2 days.

Metrics worth showing are the app's own: AI spend per club, papers stuck in indexing, queue backlogs, rate-limit refusals, not only CPU. Two traps: the global auth guard would block Prometheus, and the API-wide rate limit would count every scrape (AGENTS.md allows skipping it only for health checks), so /metrics is served on a separate internal port.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The API exposes Prometheus metrics with prom-client on a separate internal port (not the public API port), never behind the auth guard or the rate limit, and not published outside the Docker network
- [ ] #2 Metrics: requests by route and status with a response-time histogram; BullMQ waiting and failed jobs for every queue (mail, notifications, club-updates, paper-lookup, paper-index and its dead-letter queue, files, ranking); rate-limit refusals; route labels use the route pattern, never ids, so cardinality stays bounded
- [ ] #3 docker-compose.yml runs Prometheus and Grafana under an optional 'monitoring' profile, for the full Docker setup (the 'app' profile): Prometheus scrapes the API container inside the Docker network. Under npm run dev the API still serves metrics, on localhost only, and the monitoring profile is not supported; the README says so. npm run setup and the README quick start (and its CI job) do not start them
- [ ] #4 Grafana's data sources and one dashboard are provisioned from files in the repo: traffic, error rate, p95 latency, queue backlogs, and AI cost per club and per feature read from ai_run in Postgres through a read-only role. ai_run has forced row-level security and only cedar_app may read it today, so a migration adds the role and its own SELECT policy on ai_run (read only, no other table), and the panel reads totals per club and feature, never user ids
- [ ] #5 Two alert rules exist and are documented: a 5xx rate above a threshold, and a growing paper-index dead-letter queue
- [ ] #6 No metric carries personal data (no emails, names or user ids as labels)
- [ ] #7 A unit test checks the metrics endpoint's output; the README and ARCHITECTURE.md (with a Decision Log line) say how to start it and what each panel means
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
