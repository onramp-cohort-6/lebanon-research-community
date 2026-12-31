---
id: TASK-123
title: Co-authors confirm or object
status: To Do
assignee: []
created_date: '2026-12-31T08:32:35Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-119
priority: medium
type: feature
ordinal: 107000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
For community papers only: an author list behind a DOI or arXiv id is already public. The uploader confirms that all co-authors agreed. After the paper is accepted, never before, each co-author gets one email. The paper does not wait for them.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The uploader adds co-authors by name and email, up to a set number (test)
- [ ] #2 Each gets one email and at most one reminder, sent only after the paper is accepted (test)
- [ ] #3 The email's page offers Yes, I'm an author and This isn't right, and works without an account; opening the link alone changes nothing, because mail scanners open links (test)
- [ ] #4 Registered co-authors also get a notification
- [ ] #5 Until they confirm, the name shows as not confirmed and is not linked to a profile (test)
- [ ] #6 An objection hides the paper and sends it to the review page (test)
- [ ] #7 A person can say never email me again, and we respect it for every later paper (test)
- [ ] #8 Co-authors' email addresses are never shown to other users (test)
- [ ] #9 After confirming, a person without an account is invited to join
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
