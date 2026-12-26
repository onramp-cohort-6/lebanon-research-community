---
id: TASK-97
title: 'AI answers: cite the exact paragraph, and no paragraph codes in the text'
status: In Progress
assignee:
  - '@mohamadKrayem'
created_date: '2026-12-26T16:54:33Z'
updated_date: '2026-12-26T17:07:49Z'
labels:
  - backend
milestone: m-3
dependencies: []
priority: high
ordinal: 88000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Found by a run with a real Gemini key on Dec 26. Ask this paper: the prompt names only the first and last paragraph of each passage, so the model guesses and its links open a paragraph that does not hold the claim. Plain English: the text itself shows codes such as [s2p2, s4p0]. The fake provider hides both.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Every paragraph in an Ask passage carries its own id in the prompt, and a point cites the paragraph its claim is in
- [x] #2 Paragraph codes the model writes into a text are never shown, in the reading modes and in Ask
- [x] #3 Tests use the real answers that failed
- [x] #4 Checked with a real key on papers other than the demo ones
<!-- AC:END -->

## Definition of Done
<!-- DOD:BEGIN -->
- [ ] #1 CI green on the PR: lint, types, unit, format, build, e2e
- [x] #2 Tests cover the business logic this task adds
- [x] #3 Every query on a tenant table filters by workspaceId (AGENTS.md)
- [x] #4 Request and response shapes live in packages/contracts
- [x] #5 The mock routes this task replaces are deleted from apps/web/lib/mock-api
- [x] #6 New endpoints are listed in the API contract in ARCHITECTURE.md
- [x] #7 PR template filled, this task linked, under about 1,500 changed lines
- [ ] #8 Approved by a teammate before merge
<!-- DOD:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Checked on Dec 26 with a real key on arXiv 2611.38711 (a paper that is not in the demo): indexed, Plain English, Technical and one question; all four citations of the answer open the paragraph that states the claim. Label check without AI on six public papers: 511 of 511 paragraphs labelled correctly, 245 of them had no id in the prompt before.
<!-- SECTION:NOTES:END -->
