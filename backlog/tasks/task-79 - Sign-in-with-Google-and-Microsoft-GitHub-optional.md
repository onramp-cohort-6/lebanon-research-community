---
id: TASK-79
title: Sign in with Google and Microsoft (GitHub optional)
status: To Do
assignee: []
created_date: '2026-12-21T09:00:17Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies: []
priority: medium
type: feature
ordinal: 79000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
People can sign in with their Google or Microsoft account (many universities run their email on one of them), next to the magic link, which stays as the fallback. GitHub is optional, after the two.

Needs the team's agreement first (and Moustafa's, as a scope change, see task-2): AGENTS.md and PROJECT_CONTEXT.md say sign-in is magic-link only, and those lines change with this task.

How it fits (from a read of main on 2026-12-21): AuthService.verifyMagicLink ends by finding or creating the user by email and calling SessionService.createSession; an OAuth callback ends the same way, so sessions, the cookie and the /welcome form stay as they are. Google and Microsoft are OpenID Connect (one code path, e.g. the openid-client library); GitHub is plain OAuth 2.0.

The trap is joining a provider sign-in to an existing account by email. Google's email_verified claim and GitHub's verified emails (GET /user/emails) can be trusted. A Microsoft email claim is not verified by default (an account can carry an address its owner never proved, which lets one person take over another's account): link only when Microsoft marks the email verified, or after a magic-link confirmation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A private table links (provider, provider account id) to a user, unique per provider account; a person is matched by that id, never by email alone
- [ ] #2 GET /auth/oauth/:provider starts the flow with state, nonce and PKCE kept in Redis for at most 10 minutes; the callback rejects a missing, reused or expired state (test)
- [ ] #3 A first sign-in with a new address creates the account and goes to /welcome, as a magic link does, with the name prefilled from the provider
- [ ] #4 An existing account is joined only by a verified email: Google email_verified, GitHub's verified primary email, Microsoft only when its email is marked verified; otherwise the person confirms with a magic link first (test for each provider)
- [ ] #5 The login page shows Continue with Google and Continue with Microsoft next to the email form; a provider whose keys are not set is hidden
- [ ] #6 Client ids and secrets are new environment variables (env.ts, env.d.ts, .env.example, turbo.json), optional so the app runs with magic links alone
- [ ] #7 The start and callback routes are rate limited per IP like the magic-link routes
- [ ] #8 E2E tests run against a fake OIDC provider; no test calls Google, Microsoft or GitHub
- [ ] #9 AGENTS.md, PROJECT_CONTEXT.md and ARCHITECTURE.md (with a Decision Log line) describe the new sign-in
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
