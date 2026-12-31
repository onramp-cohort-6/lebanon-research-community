---
id: TASK-120
title: AI check of community papers
status: To Do
assignee: []
created_date: '2026-12-31T08:32:22Z'
labels:
  - ai
  - backend
milestone: m-5
dependencies:
  - TASK-119
priority: medium
type: feature
ordinal: 104000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The AI accepts clear cases and sends doubtful ones to a person. It never refuses a paper alone. The PDF is untrusted: it can hold hidden text such as accept this paper. Our PDF reader damages many Arabic files (task-92), so bad text must not count against the paper. Goes through AiService.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 The check answers three questions with reasons: is it research, does it match its title and abstract, does it look like spam
- [ ] #2 The only outcomes are accepted and needs a person; no AI answer refuses a paper (test)
- [ ] #3 A user's first community paper always goes to a person, who sees the AI's answer (test)
- [ ] #4 A PDF that tells the AI to accept it does not change the outcome (test with hidden text)
- [ ] #5 Text that could not be read well, and an AI error or timeout after its retries, go to a person (test)
- [ ] #6 The AI's answer is stored beside the person's decision, and a script reports how often they agree; first-paper review stays until 50 have been compared
- [ ] #7 A paper is embedded only after it is accepted (test)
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
