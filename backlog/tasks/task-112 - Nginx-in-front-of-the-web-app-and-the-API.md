---
id: TASK-112
title: Nginx in front of the web app and the API
status: To Do
assignee: []
created_date: '2026-12-27T21:05:15Z'
labels:
  - infra
milestone: m-5
dependencies: []
priority: low
type: chore
ordinal: 96000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
One address for the site and the API, with HTTPS, when the app runs on a server of our own. Only useful with a live deployment, so take it together with task-47, and drop it if task-47 picks a managed host, which brings its own proxy and HTTPS. Not needed on a laptop: the ports in docker-compose.yml stay as they are for development. Rate limits stay in the API (ARCHITECTURE.md, decision of 2026-12-18).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 One address serves the site and, under a path of its own, the API; sign-in, sign-out and the links in emails work through it
- [ ] #2 HTTPS with a certificate that renews itself, and plain HTTP redirects to it
- [ ] #3 TRUST_PROXY_HOPS counts the proxy: two clients have separate per-IP rate limits, and a made-up X-Forwarded-For changes nothing
- [ ] #4 AI answers still arrive as a stream, not in one piece at the end
- [ ] #5 The web and API containers are reachable only through nginx in that setup
- [ ] #6 The image is pinned by tag and digest, with a memory limit and a health check, like the other services in docker-compose.yml
- [ ] #7 The README says how to run it, and the Decision Log in ARCHITECTURE.md says why nginx and what was rejected
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->
