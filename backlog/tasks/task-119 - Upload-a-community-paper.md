---
id: TASK-119
title: Upload a community paper
status: To Do
assignee: []
created_date: '2026-12-31T08:32:18Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-114
  - TASK-118
priority: medium
type: feature
ordinal: 103000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
For work with no DOI or arXiv id, such as a thesis or a report. The user uploads a PDF, sees Checking your paper, and can leave the page. Checks run in a BullMQ job. Until the AI check exists (task-120), every paper goes to the review page. Until task-123, the uploader is the only author they can list. Until task-121, only signed-in users open the PDF.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The form asks for the PDF, title, abstract, type (published paper, preprint, working paper or report, thesis or student work), language (Arabic, French or English), a short English summary, and confirmation of the right to share the file
- [ ] #2 Only a user with a complete profile submits, up to the monthly limit from task-113 (test)
- [ ] #3 The job checks that the file is a readable PDF and is not already here, by its content and its title (test)
- [ ] #4 Running the job twice changes nothing and notifies once (test)
- [ ] #5 Nobody but the submitter and the reviewers sees a paper before it is accepted, in the catalog, search or by its address (test)
- [ ] #6 An accepted paper appears on the profile, in the catalog and in public search, labelled Community, not reviewed, and gets its title and abstract vector
- [ ] #7 A refused paper shows the reason, and the user can fix it and send it again
- [ ] #8 The form asks Email me the result?; the notification comes either way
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
