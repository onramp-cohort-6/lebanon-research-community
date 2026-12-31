---
id: TASK-115
title: Add my paper by DOI or arXiv ID
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-31T08:32:00Z'
updated_date: '2026-12-31T11:11:22Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-113
  - TASK-114
priority: medium
type: feature
ordinal: 99000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
A researcher adds a paper that is already online and it shows on their profile. The Crossref and arXiv lookups exist (`apps/api/src/papers/paper-lookup.ts`). The new part is authorship: today nothing links a user to a paper. A name or ORCID typed on a profile is not proof, since anyone can type any name; task-116 adds a confirmed ORCID. Zenodo DOIs need task-93.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A user with a complete profile adds a paper by DOI or arXiv id; it is looked up in the background, and an id that does not exist is refused with a clear message
- [ ] #2 A paper already in the catalog is linked, not added twice (test)
- [ ] #3 The match rule is written in the Decision Log: what is accepted at once, and what goes to the review page (test for each case)
- [ ] #4 A user who is not in the author list never gets the paper on their profile without a person's decision (test)
- [ ] #5 The paper page and cards show Published or Preprint, not peer reviewed; a DOI from a repository such as Zenodo is not labelled Published
- [ ] #6 The profile lists the person's papers, and they can remove their own link
- [ ] #7 No PDF is asked for; the page links to the original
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
