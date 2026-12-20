# GraphRAG: summary of the Session 18 handbook (GRAG)

Source: _Session 18, GraphRAG Handbook_. Section numbers match the handbook.

GraphRAG is **out of scope for CedarScholar** unless a backlog task and a Decision Log line say otherwise. Read this before proposing it.

## When vector RAG is not enough (§2–3)

Vector RAG assumes the answer sits in a few chunks that look like the question. That fails for two kinds of question:

- **Connective (multi-hop).** The answer is spread across chunks that don't resemble the question. For example, "Is this lab's work connected to that retracted paper?", where the middle links mention neither.
- **Big picture.** The answer is in no single chunk. For example, "What are the main themes across this institution's 2,000 papers?"

Raising top-k, re-chunking or iterating LLM searches doesn't fix this reliably (§2.4).

**It isn't free and isn't always better.** It costs an LLM call per chunk at index time, plus merging and summaries. A single-fact question ("What dataset does this paper use?") is answered better and more cheaply by vector RAG. Choose based on the questions users actually ask (§3.2).

## Data model (§4)

- **A graph is two tables:** nodes (name, type, description) and edges (source, target, description, strength, **source chunk id**). Postgres is enough. Don't start with Neo4j (§4.5).
- **Decide the entity types first.** For CedarScholar that would be: researcher, institution, paper, method, dataset, topic, venue.
- **Terms:**
  - a *neighbour* is one hop away
  - a node's *degree* is its number of edges
  - a *hub* is a high-degree node
  - a *community* is a group of nodes more connected to each other than to the rest
- **In CedarScholar, nodes and edges extracted from a workspace's papers are tenant data,** with `workspace_id` on both tables and filtered in every query.

## Build pipeline, all at index time (§5–7)

| Step                 | LLM?                | Rule                                                                                             |
| -------------------- | ------------------- | ------------------------------------------------------------------------------------------------ |
| 1. Chunk             | No                  | About 600 tokens. Smaller chunks find about twice the entity references of 2,400-token ones. Use the same chunks as vector RAG. |
| 2. Extract           | Yes, one chunk per call | List the entity types; define every field and the 1–10 strength scale; keep exact names as written; store the chunk id on each edge. |
| 3. Resolve entities  | Rules, then LLM     | Lowercase, drop titles and company endings, remove varying punctuation. Match on cleaned name **and type**, and send name, type and description to the LLM for look-alikes. |
| 4. Summarise nodes   | Yes                 | Merge the descriptions of combined nodes into one summary, and embed it for local search.       |
| 5. Communities       | No (graph algorithm, e.g. Leiden) | Start with one level.                                                              |
| 6. Community reports | Yes                 | A title, summary and key findings per community.                                                 |
| 7. Embed             | Embedding model     | Node summaries (and the chunks).                                                                 |

**Over-merging is worse than under-merging.** Merging two different "Dr. Haddad"s invents a link, and the system then states something false with confidence. Under-merging only loses a link (§6.2).

## Question time (§8–9)

- **Global search** answers big-picture questions:
  1. Split the community reports into batches.
  2. Map: each batch returns points scored 0–100 for helpfulness.
  3. Reduce: drop the zeros and keep the best points.
  4. Answer from those points.
- **Local search** answers connective questions:
  1. Embed the question.
  2. Find the top node summaries.
  3. Walk **one** hop.
  4. Gather the source chunks.
  5. Answer.
- **Hybrid** (recommended): run the vector search over chunks and the graph lookup in parallel, rerank the union, then make one final LLM call. The lookups are cheap database queries.
  - An LLM router that picks one path first is also valid, but adds a call to every question.
- **Show which nodes and edges were used, with their strength** ("confidence 6/10"). Strength is LLM-generated and can be wrong (§5.2).

## Build order and common mistakes (§10)

**Build order:**

1. Build the graph.
2. Verify that duplicates merged and that known paths connect.
3. Only then write retrieval.

**Mistakes:**

- chunks of 1,000+ tokens
- several chunks per extraction call
- no list of entity types
- an undefined strength scale
- skipping name cleaning
- merging on name alone
- not storing the source chunk on edges
- not embedding node summaries
- sending raw chunks for big-picture questions
- starting with a graph database
