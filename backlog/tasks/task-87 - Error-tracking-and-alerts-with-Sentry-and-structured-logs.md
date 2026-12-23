---
id: TASK-87
title: Error tracking and alerts with Sentry, and structured logs
status: To Do
assignee: []
created_date: '2026-12-21T14:58:56Z'
updated_date: '2026-12-23T06:57:49Z'
labels:
  - backend
  - frontend
  - infra
milestone: m-5
dependencies: []
priority: medium
type: feature
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Today errors are only seen by someone reading the server output: the API logs plain text through NestJS's Logger, a 500 is logged with its request ID, and the mail, notification and club-updates jobs log one 'failed for good' line when their retries run out ('what an alert watches for'), but nothing watches. apps/web/app/error.tsx has a TODO to wire up an error sink. Send errors to Sentry (free tier), alert on them, and make the logs searchable. Pairs with deployment (task-47); complements Prometheus and Grafana (task-86), which cover metrics.

Privacy is the main trap: requests and logs here carry sign-in tokens (/auth/verify?token=), invitation and unsubscribe tokens, emails and session cookies. None may reach Sentry or the logs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The API reports unhandled errors and every 500 to Sentry from ApiExceptionFilter, tagged with the request ID, route pattern and release (commit SHA); 4xx answers are not reported
- [ ] #2 The web app reports errors from app/error.tsx and global-error, replacing the TODO there, with source maps uploaded at build time so stack traces point at the source
- [ ] #3 A background job that runs out of retries (mail, notifications, club-updates, paper-lookup, paper-index, files, ranking) is reported to Sentry with its queue and job name, never its payload
- [ ] #4 The scheduled jobs (the daily club-updates plan, the notification sweeper, the nightly ranking, the hourly file cleanup in files.module.ts) report check-ins to Sentry Crons, so a job that stops running raises an alert
- [ ] #5 Nothing personal or secret is sent, from the API or the web app: cookies, the Authorization header, query strings with tokens (sign-in, invitation and unsubscribe links carry ?token= in the page address), request bodies and emails are scrubbed in beforeSend on both, and a unit test on each side proves a sign-in token and an email are removed
- [ ] #6 Alert rules, documented in ARCHITECTURE.md: a new kind of error, a spike of 500s, a failed or missed cron check-in; each goes to the team by email
- [ ] #7 Logs are JSON (nestjs-pino) with the request ID on every line of a request, and the same scrubbing; readable in a terminal in development
- [ ] #8 Add GET /health (it does not exist yet: Docker Compose polls /, which only answers a greeting, app.controller.ts): it checks Postgres and Redis and answers 503 when either is down, is skipped by the rate limit (@SkipRateLimit) and is public; the API's Compose healthcheck moves to it, so an uptime monitor and Docker watch the same thing
- [ ] #9 SENTRY_DSN (API) and NEXT_PUBLIC_SENTRY_DSN (web) are optional environment variables (env.ts, env.d.ts, .env.example, turbo.json): unset, nothing is sent, so development, tests and CI send nothing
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
