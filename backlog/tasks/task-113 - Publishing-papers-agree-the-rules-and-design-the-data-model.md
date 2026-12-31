---
id: TASK-113
title: 'Publishing papers: agree the rules and design the data model'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-31T08:31:52Z'
updated_date: '2026-12-31T10:28:57Z'
labels:
  - docs
  - backend
milestone: m-5
dependencies: []
priority: medium
type: spike
ordinal: 97000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Anyone with a complete profile can share research, and readers always see what has been reviewed. Two ways in: a paper with a DOI or arXiv id, or a community paper (a PDF with no id). We check that a paper is genuine research, not that its results are correct. This task settles the open questions and the tables before task-114 to task-128 start.

To keep in mind: every row in `paper` is public to all signed-in users and needs a DOI or arXiv id today, so a paper still being checked needs its own place. `docs/DATABASE_DESIGN.md` and the public search index (task-111) are affected. Not planned: Grobid, our own DOIs, datasets and code, our own peer review.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 The team's answers are in the Decision Log: who reviews doubtful papers and how fast (suggested: platform admins, 3 days), the monthly limit (suggested: 2 community papers a person), abstracts without signing in (suggested: yes), the club defaults
- [x] #2 docs/DATABASE_DESIGN.md has the tables for a submission and its states, authorship and its confirmation, the label, the type, the language and the club shown on a paper
- [x] #3 The design says how a paper that is not accepted yet stays out of the catalog, public search and recommendations
- [x] #4 The labels are fixed: Published; Preprint, not peer reviewed; Community, not reviewed. Verified is not used, because it already means an institution confirmed an achievement
- [x] #5 The design says how a paper on a profile relates to a PUBLICATION achievement, so nobody enters the same paper twice
- [x] #6 PROJECT_CONTEXT.md describes publishing, and that a private draft becomes public only when its author chooses
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [ ] #2 Tests cover the business logic this task adds
- [ ] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [ ] #4 Request and response shapes live in packages/contracts
- [ ] #5 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #6 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #7 Approved by a teammate before merge
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Design only: no code, table or endpoint changes, so the Definition of Done items about tests, tenant queries, contracts and endpoints apply to task-114 to task-128. The rules are Mohamad's decision of Dec 31; the team agrees or changes them in the PR's review.
<!-- SECTION:NOTES:END -->
