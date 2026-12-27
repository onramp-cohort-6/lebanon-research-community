---
id: TASK-93
title: Find more abstracts and accept more ways to paste a paper
status: To Do
assignee: []
created_date: '2026-12-25T11:26:40Z'
labels:
  - backend
  - frontend
milestone: m-5
dependencies:
  - TASK-17
  - TASK-50
priority: medium
ordinal: 87000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stretch, and close to task-50: check with @RaefKrayem before starting.

The problem, measured on Dec 25 with our own lookup code. Of 257 random papers with a Lebanese author, we find 92% but only 33% come with an abstract. A DOI paper without an abstract has nothing to index, so it shows "Indexing failed" and AI does not work on it. BERT by its DOI (10.18653/v1/N19-1423) is one example.

What would help. Asking OpenAlex for a missing abstract, and doi.org for a DOI Crossref does not hold (Zenodo, arXiv's own DOIs, some theses), raises 33% to 66%.

Also found: a link pasted without https://, an id typed in the wrong tab, and a DOI with a full stop at the end all fail today, and NOT_FOUND is never looked up again.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 A DOI Crossref does not hold is looked up at doi.org before it is NOT_FOUND
- [ ] #2 A paper found without an abstract gets one from OpenAlex when it has one
- [ ] #3 Links without https://, a trailing full stop and arXiv DOIs are accepted, and an arXiv DOI and its arXiv id are one paper
- [ ] #4 A paper with no text says what is missing instead of Indexing failed
- [ ] #5 A paper that was not found can be looked up again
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

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
A suggestion; whoever takes it decides.

1. normalizeDoi and normalizeArxivId (apps/api/src/papers/paper-identifiers.ts): accept links without https://, drop a final full stop, turn 10.48550/arxiv.X into the arXiv id X. Detect the type from the text, so one box can replace the two tabs.
2. HttpPaperLookup (paper-lookup.ts): on a Crossref 404, ask doi.org with Accept: application/vnd.citationstyles.csl+json. When there is no abstract, ask OpenAlex by DOI. Keep the 10 s limit, log every call, and check OpenAlex's current terms and limits first.
3. A paper with no text is not broken: say "Added. AI needs its abstract or PDF" instead of "Indexing failed".

Out of scope: title search, and attaching a PDF to a DOI paper.
<!-- SECTION:PLAN:END -->
