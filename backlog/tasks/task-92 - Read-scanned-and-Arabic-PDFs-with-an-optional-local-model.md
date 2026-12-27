---
id: TASK-92
title: Read scanned and Arabic PDFs with an optional local model
status: To Do
assignee: []
created_date: '2026-12-25T11:26:16Z'
labels:
  - backend
  - ai
milestone: m-5
dependencies:
  - TASK-20
priority: low
ordinal: 86000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Stretch: take it only when no core task is ready (task-37, task-38 and task-39 come first). Off by default, so nobody has to install anything.

The problem, measured on Dec 25. On 27 random open Arabic PDFs, our reader got at least 90% of the abstract's words right on 1; the typical paper got 57%. 26 of the 27 pass today's check for readable text, so damaged text would be indexed without a warning. A scan is refused.

What worked. PaddleOCR-VL 1.8 (Apache-2.0, 1.8 GB, runs in Ollama) reads each page as a picture: 24 of the 27 reached 90%, and the one real scan went from 0% to 95%. Poppler reached 10 of 27. GROBID did not help: it refuses scans and did worse than our reader on Arabic.

Cost: about 6 s a page on a laptop graphics card, 50 to 60 s without one, about 1.3 GB of memory.

Not measured: tables, formulas, phone photos, and whether AI answers improve.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 With no model server set, indexing behaves as today, and a scanned PDF's message says what to do
- [ ] #2 With one set, a scanned PDF and an Arabic PDF are indexed from the pages read as pictures; other PDFs keep the fast reader
- [ ] #3 The paper shows its progress by page, and how many pages could not be read
- [ ] #4 A slow scan does not hold up the indexing of other papers
- [ ] #5 If the server is down, no paper is lost: an Arabic PDF falls back to the fast reader
- [ ] #6 Tests use a fake reader; the README explains the optional setup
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

1. An optional setting with the model server's address. Empty means off, which is the default and what CI uses.
2. A small page reader interface with an Ollama version and a fake for tests, like PaperLookup and PaperPdfSource.
3. It fits in fromPdf() in apps/api/src/papers/indexing/paper-index.service.ts. Render pages inside the locked-down child process of pdf-text.ts. Check whether pdf-parse can already render pages before adding a package.
4. Give slow reads their own queue: the index worker sets no concurrency, so one long scan would hold up every other paper.
5. Settings that worked: 130 dpi grey PNG, prompt "OCR:", temperature 0, num_ctx 8192, num_predict 3000. Model: PaddlePaddle/PaddleOCR-VL-1.8-GGUF on Hugging Face, both files.
6. Known failures: a two-column page and a watermarked page. One made the model repeat itself until the limit (done_reason "length"): count such a page as unread. Cropped to one block of text, both read at 98% or more.

If time is short, ship only a clear message for scanned PDFs. A migration needs the reviewer's explicit approval.
<!-- SECTION:PLAN:END -->
