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

The trap is trusting a provider's email, both when joining an existing account and when creating a new one. If a new account is created from an unproved address, an attacker can create it first with a provider account that shows the victim's address; when the victim later signs in by magic link, the lookup by email (apps/api/src/auth/auth.service.ts) signs them in to that account, while the attacker's provider sign-in keeps working (account pre-hijacking). So every account, new or existing, is created or joined only from a proved address:
- Google: email_verified is authoritative only for @gmail.com addresses and for Workspace accounts (email_verified true and hd set). Any other Google address confirms by magic link.
- Microsoft: the email claim is not verified by default, and the verified marker (xms_edov) is an optional claim that is no longer offered in the settings screen. So a first Microsoft sign-in always confirms by magic link. The account is identified by tid + oid (tenant id and object id), as Microsoft recommends, never by the email claim.
- GitHub: only its verified primary email (GET /user/emails).
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A private table links (provider, provider account id) to a user, unique per provider account; Microsoft's id is tid + oid; a person is matched by that id, never by email alone
- [ ] #2 GET /auth/oauth/:provider starts the flow with state, nonce and PKCE kept in Redis for at most 10 minutes, and binds it to the browser with a short-lived HttpOnly cookie that the callback compares with state (RFC 9700); the callback rejects a missing, reused, expired or other-browser state (test)
- [ ] #3 A first sign-in with a new address creates the account only from a proved email (the rules in the description); otherwise the person confirms with a magic link first, and the account is created when that link is used. It then goes to /welcome, as a magic link does, with the name prefilled from the provider (test: an unproved address creates no account)
- [ ] #4 An existing account is joined only from a proved email: Google email_verified for @gmail.com or a Workspace account (hd set), GitHub's verified primary email; every other Google address and every first Microsoft sign-in confirm with a magic link first (test for each provider)
- [ ] #5 The login page shows Continue with Google and Continue with Microsoft next to the email form; a provider whose keys are not set is hidden
- [ ] #6 Client ids and secrets are new environment variables (env.ts, env.d.ts, .env.example, turbo.json), optional so the app runs with magic links alone
- [ ] #7 The start and callback routes are rate limited per IP like the magic-link routes
- [ ] #8 E2E tests run against a fake OIDC provider; no test calls Google, Microsoft or GitHub
- [ ] #9 AGENTS.md, PROJECT_CONTEXT.md and ARCHITECTURE.md (with a Decision Log line) describe the new sign-in
- [ ] #10 A provider sign-in started from a club invitation link comes back to the invitation, as the magic link does (apps/web/lib/return-to.ts)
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
