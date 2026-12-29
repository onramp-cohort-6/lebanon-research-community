# Public search: plan

Status: built on 2026-12-27 (task-111). How it works now, and the measurements: [ARCHITECTURE.md, Public search](../ARCHITECTURE.md#public-search). This file keeps the reasons and what changed on the way.

## Goal

One search over everything public: papers (title, abstract, authors), people, clubs and institutions. It forgives typos, answers as you type, and finds papers by meaning as well as by keyword.

It is designed for a few million papers. Today's data is far smaller, and we say so when we present it. PostgreSQL stays the source of truth.

Not in this plan: club libraries, notes and AI answers. They stay in PostgreSQL, where row-level security keeps clubs apart (`docs/row-level-security.md`).

## Today

| Search                               | How                                       | Limit                                             |
| :----------------------------------- | :---------------------------------------- | :------------------------------------------------ |
| Public papers (`catalog.service.ts`) | Full-text, `paper.search_text`, GIN index | No typos; authors are not searched                |
| People (`directory-query.ts`)        | `ILIKE`, no index                         | No typos; reads every row                         |
| Clubs (`clubs.service.ts`)           | `ILIKE`, no index                         | No typos; reads every row; not on the search page |
| Institutions                         | Not on the search page                    |                                                   |
| Club library                         | Full-text, and pgvector for meaning       | Out of scope                                      |

## Which engine

| Engine                 | Why, or why not                                                                                                                |
| :--------------------- | :----------------------------------------------------------------------------------------------------------------------------- |
| PostgreSQL + `pg_trgm` | Enough for today's data, and the baseline we measure against. At millions of papers it must score every match of a common word |
| **Meilisearch**        | Chosen for public data: typos, results as you type, keyword and meaning in one search                                          |
| Qdrant                 | No typo tolerance, and Meilisearch already searches by meaning. A second engine is not needed                                  |
| OpenSearch             | Spreads one index over many servers, but heavy to run. The next step past one server                                           |

Meilisearch's free Community Edition (MIT) runs an index on one server. Sharding and replication need the paid Enterprise Edition.

## Design

```text
write -> PostgreSQL (row + search_outbox row, one transaction)
                      |
             BullMQ job, one at a time -> reads the current row -> Meilisearch

search -> API -> Meilisearch (ids only) -> PostgreSQL (the cards) -> browser
              \-> PostgreSQL search, when Meilisearch is off, slow or down
```

1. **Outbox by triggers.** Triggers on the tables behind the four indexes add `(kind, entity_id)` to `search_outbox`. This data is written from about ten services and some raw SQL (ranking, ratings), so a call in each service would be forgotten.
2. **One worker at a time.** It claims a batch, reads each row as it is now, sends the document (or a delete if the row is gone or no longer public), waits for Meilisearch to confirm, then deletes the claimed outbox rows. Repeats and wrong order do no harm, because it always sends the current state. Two workers could overwrite new data with old, so concurrency is 1.
3. **Search returns ids only.** The API loads the cards from PostgreSQL with today's code (`cards(ids)`), and checks again that each row is public. An out-of-date index can miss a result, but cannot show deleted or changed data.
4. **Fallback.** A search has 300 ms. After repeated failures the API uses PostgreSQL for 30 seconds before trying again. `/ready` does not depend on Meilisearch. Without `MEILI_URL` the API uses PostgreSQL only.
5. **Rebuild.** A script fills a new index and swaps it in with one atomic call. The outbox worker is paused while it runs, then catches up.
6. **Nightly check.** A job compares ids and `updated_at` on both sides and puts the differences in the outbox.
7. **Only the API talks to Meilisearch.** The port is bound to 127.0.0.1, the API uses a key limited to these indexes, and session checks and rate limits stay as they are.

| Index                          | Searched                                 | Filters                                    | Order after relevance |
| :----------------------------- | :--------------------------------------- | :----------------------------------------- | :-------------------- |
| `papers`                       | title, authors, abstract, and by meaning | topic, year                                | citations             |
| `people`                       | name, institution, headline              | city, abroad, institution, field, verified | name                  |
| `clubs`                        | name, topics, description                | join policy, field                         | ranked score          |
| `institutions` (approved only) | name, short name                         | none                                       | name                  |

- Browsing without words stays in PostgreSQL, with its keyset cursors. Only requests with `q` go to Meilisearch.
- Meilisearch returns at most 1,000 results per search by default and we keep that. A page cursor names its engine; if the engine changes between two pages, the API asks the user to search again.
- By default it accepts one typo from 5 letters and two from 9. "Hadad" finds "Haddad". "Leila" for "Layla" is two changes in a short word, so it needs a synonym list.
- Every word must match, as today. Quotes and `-word` must keep working; `OR` needs a check in step 1.

## Search by meaning (papers only)

People, clubs and institutions are looked up by name, so they stay keyword only.

1. When a paper is found, a job turns its title and abstract into a vector through `AiService`, in batches. The vector is saved in PostgreSQL (`Paper.embedding`, already foreseen in `DATABASE_DESIGN.md` section 3) with its model name, and the outbox copies it to Meilisearch. It is made again only when the title, the abstract or the model changes.
2. While someone types, the search is keyword only: no AI call.
3. On Enter, the search text becomes a vector too, and Meilisearch mixes both kinds of results (`semanticRatio`, 0.5 to start, set by the measurements).
4. If the AI is slow, down or over its limit, the search is keyword only.
5. Quoted searches and the "newest" and "most cited" orders stay keyword only. A search by meaning always finds something, however far off, so weak matches are cut below a score chosen from the test searches.

### Query cache

It lives in PostgreSQL, in `search_query_embedding`: a hash of the trimmed, lower-cased text and the model name (together the key), the vector, `created_at` and `last_used_at`.

- It is a table, not Redis: it survives a Redis restart and takes no memory from the job queues. Reading one row by its key costs far less than the AI call it saves.
- A vector does not go out of date, and a new model makes new keys. A nightly job deletes rows not used for 30 days. `last_used_at` is written at most once a day per row, so a hit is normally only a read.
- One row is about 6 KB (1,536 numbers), so 10,000 searches take about 60 MB.
- It stores no user id and no readable text. The hash of a short search can still be guessed, so no endpoint returns this table.
- If two people search the same new text at once, both call the AI and the second insert does nothing.
- Search results are not cached: they would go out of date, and each card holds the viewer's own lists and clubs.

The search text goes to Gemini, so "Data privacy" in `ARCHITECTURE.md` gets a row for it.

## Steps

| Step                 | What                                                                                                                 | Done when                                                                        |
| :------------------- | :------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------- |
| 1. Papers by keyword | Import the scraper's papers; Meilisearch in Compose; outbox, worker, rebuild script; `GET /papers` with the fallback | A misspelled title is found, and stopping Meilisearch leaves search working      |
| 2. Papers by meaning | Paper vectors, query cache, mixed results                                                                            | A description in other words finds the paper; a repeated search makes no AI call |
| 3. Everything else   | People, clubs and institutions: indexes, endpoints, tabs                                                             | Each is found with a typo in its name                                            |
| 4. As you type       | Results under the header search box                                                                                  | Works by keyboard; no AI call while typing                                       |
| 5. Measure           | The comparison below                                                                                                 | The results table is in `ARCHITECTURE.md`                                        |

Each step works on its own, so we can stop after any of them.

**Papers.** The scraper has 2,695 distinct ones we can use, from arXiv and the ACL Anthology with abstracts and from ORKG without. ORKG papers are matched on title and DOI, so one that is also in another source is not added twice. One command imports them and another removes them. The export file stays out of git.

**Quality,** on the real papers: about 200 searches (exact, one typo, author names, ideas in other words), counting how often the right paper is in the first 10. Compared: PostgreSQL full-text, `pg_trgm`, and Meilisearch by keyword, by meaning and mixed.

**Speed,** on generated records: 100,000, then up to 1,000,000 for keyword, and about 100,000 for meaning, because the vectors of a million papers take about 6 GB. Measured: 50th and 95th percentile with 1 and 20 users at once, index size, memory, build time, and search time with and without the query cache. Generated text measures speed only, never quality.

## Risks

| Risk                                                    | What we do                                                                                                      |
| :------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------- |
| Time: Sprint 5 ends Jan 8                               | The steps are in order of value; stop after any of them                                                         |
| "Why not only PostgreSQL?"                              | Answer with the measurements, and say that today's data alone would not need Meilisearch                        |
| Cost of AI calls                                        | Batches for papers, the query cache, and `@RateLimit(AI_RATE_LIMIT)` on searches by meaning                     |
| Too much data for a laptop (11 GB shared by everything) | Start at 100,000; report the size reached, never a guess beyond it                                              |
| Private data in the index                               | Only public fields are sent; a test checks that a club's draft, note or member-only text never reaches an index |
| Triggers slow down writes                               | Measured on the profile form and the nightly ranking                                                            |
| Overlap with task-53                                    | Step 2 does its second criterion (search by meaning over public papers), so that criterion is ticked there too  |

## What changed while building

- **Merging.** Meilisearch's own mix (`semanticRatio`) lost misspelled author names, so keyword and meaning are two searches merged by rank.
- **Clubs** are filtered in PostgreSQL, because one filter depends on who asks. **Year** is not a filter: no screen has one.
- **The nightly check** compares a hash of each document, not `updated_at`: a paper's topics and authors change without touching its row.
- **Typos** are forgiven from 4 and 8 letters, not 5 and 9: short names were missed.
- **A cursor** names its engine, and whether the list was also by meaning. PostgreSQL finishes a list it started; a list Meilisearch started is not continued by PostgreSQL, which has another order: "Show more" answers 503 and can be tried again.
- **Speed** was measured up to 100,000 papers. A million did not fit in the memory of the laptop next to everything else.

## Papers from the scraper

The scraper project's database has 2,858 paper pages; 2,695 are distinct and have a DOI or an arXiv id, which our `paper` table requires. With its Postgres running:

```bash
docker exec scraper-postgres-1 psql -U scraper_owner -d scraper -X -Atc "
  SELECT jsonb_build_object('site', s.key) || (v.attributes - 'contributions' - 'researchProblems')
    FROM pages p JOIN sites s ON s.id = p.site_id JOIN versions v ON v.id = p.latest_version_id
   WHERE v.attributes->>'pageType' = 'paper' ORDER BY p.id" > papers.jsonl
npm run db:papers -- add papers.jsonl
```

Their vectors are made by the running API. The free tier of the Gemini API stopped after about 1,000 texts in a day; with billing on, 1,868 papers took 43 seconds and 9 cents.

To repeat the measurements: `npm run search:quality --workspace=api` on this database, and `npm run search:speed --workspace=api -- 100000 20000` on a copy of it whose name ends in `_speed`.

## Sources

- [Meilisearch Enterprise Edition](https://www.meilisearch.com/docs/resources/self_hosting/enterprise_edition)
- [Hybrid search](https://www.meilisearch.com/docs/capabilities/hybrid_search/overview)
- [Swap indexes](https://www.meilisearch.com/docs/reference/api/indexes/swap-indexes)
- [Typo tolerance](https://www.meilisearch.com/docs/capabilities/full_text_search/relevancy/typo_tolerance_settings)
- [Performance tuning](https://www.meilisearch.com/docs/capabilities/full_text_search/advanced/performance_tuning)
