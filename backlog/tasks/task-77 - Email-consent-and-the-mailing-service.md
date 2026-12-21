---
id: TASK-77
title: Email consent and the mailing service
status: Done
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-20T15:57:09Z'
updated_date: '2026-12-21T21:23:06Z'
field_updated_at:
  status: '2026-12-21T21:23:06.073Z'
labels:
  - backend
  - frontend
milestone: m-3
dependencies: []
priority: high
ordinal: 77000
workflow_history:
  - at: '2026-12-21T21:23:06Z'
    from: In Progress
    status: Done
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Emails are opt-in by category, asked by a popover at most every 60 days and editable in settings (decided with the team lead, 2026-12-20). Sending is a non-blocking queue job, so no operation waits for or fails on an email. Real SMTP replaces the Mailpit-only client, so sign-in emails can reach real users in production. Notification emails (task-52) and the club updates summary build on this.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every email goes through MailService.enqueue, which only adds a job to the mail queue; the operation that triggered it succeeds even when Redis or SMTP is down (test). Only the sign-in link reports a failure to queue
- [x] #2 The mail worker renders the template and sends over SMTP (SMTP_URL; Mailpit locally) with timeouts, retries with backoff and jitter, and an error log when a job fails for good
- [x] #3 packages/emails: one branded React Email layout, HTML plus plain text; the sign-in email uses it; a preview script shows every template
- [x] #4 Email categories (notifications, club updates, news and offers) start off; each change is recorded with when and where it was made (popover, settings)
- [x] #5 A popover asks an onboarded user who never agreed, at most once every 60 days; Not now or saving nothing asks again after 60 days; once they agreed it never shows again (tests)
- [x] #6 Settings has an Email section with the same categories
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [x] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
- [ ] #9 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #10 Tests cover the business logic this task adds
- [ ] #11 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #12 Request and response shapes live in packages/contracts
- [ ] #13 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [ ] #14 New endpoints are listed in the API contract in ARCHITECTURE.md
- [ ] #15 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #16 Approved by a teammate before merge
<!-- DOD:END -->
