export const SEARCH_QUEUE = 'search';
export const SEARCH_JOBS = {
  SYNC: 'sync',
  REBUILD: 'rebuild',
  NIGHTLY: 'nightly',
} as const;

/** The public things search finds, as search_outbox.kind names them. */
export const SEARCH_KINDS = ['PAPER', 'PERSON', 'CLUB', 'INSTITUTION'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

/** Meilisearch when MEILI_URL is set, else null: PostgreSQL answers alone. */
export const SEARCH_ENGINE = Symbol('SEARCH_ENGINE');

/** How often the outbox is read: a change is searchable a few seconds later. */
export const SYNC_EVERY_MS = 2_000;
/** Documents sent in one request; a paper with its vector is about 20 KB. */
export const SYNC_BATCH = 500;
/**
 * Outbox rows read at once. Far more than SYNC_BATCH: a new paper writes one
 * for itself, for each author and for each topic, and is sent once.
 */
export const OUTBOX_BATCH = 10_000;
/** A change that waited this long means the sync is broken: an error is logged. */
export const READY_FOR_MS = 60_000; // between checks that each index exists
export const SYNC_LATE_MS = 10 * 60_000;
/** The same problem is logged at most this often. */
export const LOG_AGAIN_MS = 5 * 60_000;

/** A search waits this long for Meilisearch, then PostgreSQL answers. */
export const SEARCH_TIMEOUT_MS = 300;
/**
 * After this many failures in a row, searches skip Meilisearch for a while.
 * Searches that fail at the same time count as one.
 */
export const BREAKER_FAILURES = 3;
export const BREAKER_OPEN_MS = 30_000;

/** Meilisearch returns no result past this one (its default, maxTotalHits). */
export const MAX_RESULTS = 1_000;

/** With no Meilisearch nothing reads the outbox: it keeps this many days. */
export const OUTBOX_KEEP_DAYS = 7;

// Search by meaning (papers only)
export const SEARCH_EMBED_QUEUE = 'search-embed';
/** How often papers without a vector are looked for. */
export const EMBED_EVERY_MS = 60_000;
/** Papers in one AiService call: what one request to the provider takes. */
export const EMBED_BATCH = 100;
/** About 2,000 tokens, the model's limit for one text. */
export const MAX_EMBED_CHARACTERS = 8_000;
export const PAPER_EMBED_PROMPT_VERSION = 'paper-embed-v1';
export const PAPER_SEARCH_PROMPT_VERSION = 'paper-search-v1';
/** A search waits this long for its vector, then goes on by keyword only. */
export const QUERY_VECTOR_TIMEOUT_MS = 1_500;
/** A search text nobody used for this long is dropped from the cache. */
export const QUERY_CACHE_DAYS = 30;
/**
 * Papers a search by both takes by keyword: ten pages. Reading 1,000 for a
 * common word took Meilisearch 240 ms with 20 people at once, 200 took 75 ms.
 */
export const KEYWORD_RESULTS = 200;
/** Papers one search takes by meaning, besides those with its words. */
export const MEANING_RESULTS = 50;
/**
 * Papers less close than this are not shown, so a search the catalog has
 * nothing for finds nothing. On 2,699 papers (Dec 27, 2026) the right one scored
 * 0.813 and up in 223 searches, the best of 16 off-topic ones 0.797 and down
 * (`npm run search:quality` prints them for its own searches). It belongs to
 * EMBEDDING_MODEL and to the text that is embedded.
 */
export const MIN_MEANING_SCORE = 0.8;
/** When Meilisearch began a list and cannot give its next page (503). */
export const MORE_UNAVAILABLE =
  'More results are not available right now. Try again in a minute, or search again.';
