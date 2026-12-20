---
name: cedarscholar-rag
description: Use for CedarScholar's paper pipeline and anything built on it: extracting and chunking papers, the embedding worker (task-20), search by meaning or keyword (task-21, task-24), the AI reading modes (task-22), Ask this paper with citations (task-27), retrieval evaluation, and any vector or full-text SQL on PaperChunk or Paper. From the course's RAG Handbook (RAG), RAG Engineering Handbook (RAGE) and GraphRAG Handbook (GRAG).
---

# Retrieval-augmented generation (CedarScholar)

Sources:

- _RAG Handbook_ (`RAG §n`)
- _RAG Systems and AI Engineering Handbook_ (`RAGE §n`)
- _Session 18, GraphRAG Handbook_ (`GRAG §n`, summarised in `references/graphrag.md`)

The repo's decisions come first:

- `docs/DATABASE_DESIGN.md` §5 (privacy rules for AI) and §7.2 (the `PaperChunk` ER diagram)
- `docs/schema-review.md` §7–9 (HNSW, the embedding model, caches)
- the tasks' acceptance criteria
- the `cedarscholar-llm` skill, for how to call models

## The non-negotiable: retrieval stays inside the workspace

- Every query on `PaperChunk` filters by `workspaceId` **in SQL**, and by `workspacePaperId` for Ask this paper (task-27).
- Never retrieve broadly and let the model, or later code, drop other clubs' rows (RAGE §4, "missing tenant filters").
- Public features (`Paper.embedding`, public summaries) use public data only (`DATABASE_DESIGN.md` §5).
- Every retrieval endpoint gets an isolation test with uneven seeds (see `cedarscholar-testing`).

## Pipeline

**Index time (BullMQ worker, task-20):** extract → clean → chunk → embed (batched) → store

**Question time:** rewrite → search (vector + keyword) → fuse → threshold → (rerank) → prompt → stream → cite

Build and verify each stage before the next (RAGE §3). Start with a small sample of papers and scale only once the stage behaves; embedding calls cost money (RAGE §10.1).

## Extract and clean (RAG §3, §4.8)

- **Papers are PDFs.** Convert to text that keeps headings and tables (Markdown-like), then strip what isn't the paper: running headers and footers, page numbers, hyphenation at line breaks, broken encodings and reference-list noise.
- **Keep positions.** Every chunk records where it came from in the extracted text (section heading, character or page offsets). The reader's text endpoint and citation highlighting depend on it (task-20 AC #6, task-27 AC #1).
- **Images and figures:** embed text only. A figure is described in text, or skipped, never embedded raw (RAG §4.9).

## Chunking (RAG §4, RAGE §3.2, GRAG §5.1)

1. **Split on structure first:** one section per chunk (Abstract, Introduction, Methods…). Headings are the author's own topic boundaries.
2. **Split long sections by tokens, with overlap.** Repeat the last sentence or two of one chunk at the start of the next, so an idea at a boundary appears whole in at least one chunk.
3. **Keep each table whole** in its own chunk, as Markdown (RAG §4.7).
4. **Put the paper title and section heading in the chunk text** as context, and in columns for filtering (RAG §4.10).

**Size.** The handbooks give a ceiling of about 1,500 tokens (RAG §4.5) and note that ~600-token chunks find twice as many entities for graph extraction and work well for vector search too (GRAG §5.1). Aim for about 500–600 tokens with 10–15% overlap.

- Record the final size, the overlap and the reason in the Decision Log when task-20 lands. It changes cost and quality, and the demo has to explain it (LLM2 §1.5).
- Re-chunking means re-embedding.

## Embeddings and storage (RAG §5–6, RAGE §7.3)

- **Use one model for documents and queries:** `EMBEDDING_MODEL` (1,536 dimensions), called through `AiService.embed(..., 'document' | 'query')`. Vectors from different models are not comparable.
- **`PaperChunk.embeddingModel` records the model per row,** so a model change re-embeds only stale rows (task-20 AC #8).
- **Embed every chunk of a paper in one batched call.**
- **The `vector` column, the HNSW index and the generated `tsvector` column are raw SQL** appended to a `--create-only` migration (`AGENTS.md`). Prisma can't express them.
- **Indexes** (`docs/schema-review.md` §7):
  - **Ask this paper** (≈50–150 chunks): exact search on a btree `(workspace_id, workspace_paper_id)`, no vector index needed.
  - **Workspace-wide search:** an HNSW cosine index, with `SET hnsw.iterative_scan = relaxed_order` so the `workspace_id` filter doesn't return fewer than *k* rows.
  - The RAG Handbook's IVFFlat (RAG §8.3) is the other approximate option; we chose HNSW.

## Searching (RAG §8, RAGE §7–9)

**Vector search.** `<=>` is cosine **distance** (1 − similarity), so lower is closer and you sort ascending. Table and column names here are illustrative until task-20's migration fixes them:

```sql
SELECT id, workspace_paper_id, content, embedding <=> $1 AS distance
FROM paper_chunk
WHERE workspace_id = $2                     -- tenant, always
  AND embedding <=> $1 < $3                 -- relevance threshold
ORDER BY distance
LIMIT 20;
```

- **Always apply a distance threshold** (RAGE §7.2). Without one, `LIMIT 5` returns 5 rows even when none is relevant, and the model answers from noise.
  - The handbook's demo used 0.3 on OpenAI embeddings; tune ours on test questions.
  - When nothing passes the threshold, return the empty state (task-21 AC #3) or "the paper doesn't say" (task-27 AC #3), and **don't call the model**.
- **Keyword search** (task-24, RAGE §8): a generated `tsvector` column with a GIN index:
  - `to_tsvector('english', coalesce(title,'') || ' ' || coalesce(content,''))`
  - query with `websearch_to_tsquery`, rank with `ts_rank`, and use `ts_headline` for the highlighted snippets
  - it catches exact names, acronyms, gene and model names that vector search blurs
- **Hybrid search with Reciprocal Rank Fusion** (RAGE §9), when both exist: run both searches in parallel (about 20 results each), then score each chunk by `Σ 1/(60 + rank)` over the lists it appears in.
  - Use ranks, never raw scores: cosine distance and `ts_rank` are on different scales.

  ```ts
  function rrf(lists: string[][], k = 60): string[] {
    const score = new Map<string, number>();
    for (const ids of lists)
      ids.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (k + i + 1)));
    return [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)!);
  }
  ```

- **Rewrite follow-ups** (RAGE §6). In a chat, "what about their dataset?" has no subject.
  - Rewrite it into a standalone query with the small model and the conversation history.
  - Keep the static instructions first, so they can be cached.
  - The rewrite must not add topics the user didn't raise.
- **Retrieve wide, then narrow** (RAGE §4, §10.4). Fetch 10–20 candidates, and if ranking is weak, rerank with a cheap model down to 3–8 for the final prompt.

## Answering with citations (RAG §9.2, RAGE §11, LLM2 §5.5)

- **The system prompt** says, in substance:
  - answer **only** from the passages below
  - if they don't contain the answer, say so in a fixed sentence
  - cite the passage id for every claim
  - never use outside knowledge
- **Number the passages** in the prompt (`[1]`, `[2]`…) and map each number back to a `PaperChunk` id when saving `ChatCitation`, so clicking a citation highlights the passage (task-27).
- **Grounded means faithful to the passages, not "true"** (RAGE §11.2). If the paper is wrong, the answer reports what the paper says.
- **Layout for caching:** static instructions → this paper's passages → the question (see `cedarscholar-llm`).

## Evaluating retrieval (RAGE §10)

Keep a small fixture of question → expected chunk (or section) pairs for a seeded paper, and measure the **hit rate at 3**:

| Result                                          | Meaning                     | Action                                                              |
| ----------------------------------------------- | --------------------------- | ------------------------------------------------------------------- |
| Expected chunk in the top 3                     | Works                        | —                                                                   |
| In the top 10, not the top 3                    | Found but ranked badly       | Add or improve reranking                                            |
| Not in the top 10                               | The search itself is failing | Check chunking (cut mid-idea?), rewriting, hybrid search, one embedding model |

- Run it with the real model in a script, not in CI, because it costs money.
- CI tests use `FakeProvider` and check the plumbing instead: tenant filter, threshold, citation mapping, empty states.
- For answers, a second model can split an answer into claims and label each one as supported, contradicted or not found in the passages (RAGE §11.3). That's useful before the demo.

## GraphRAG: not in scope

- CedarScholar's questions are single-paper or single-library lookups, which vector and keyword search answer.
- GraphRAG is for connective questions (spanning several papers) and big-picture questions (across a whole corpus), and costs an LLM call per chunk at index time (GRAG §2–3).
- Don't start it without a backlog task and a Decision Log line. If it ever comes up (for example "how are these labs' papers connected?"), read `references/graphrag.md` first.

## Checklist

- [ ] Every `PaperChunk` query filters by `workspaceId` in SQL, with an isolation test
- [ ] Chunks are split by section, then tokens with overlap; tables are whole; positions are stored
- [ ] One embedding model, batched, with `embeddingModel` on each row
- [ ] There's a distance threshold, an empty state when nothing passes, and no model call on empty context
- [ ] The prompt allows "the paper doesn't say", and every claim cites a numbered passage mapped to a chunk id
- [ ] The hit-rate fixture was run after changing chunking, the model or retrieval
