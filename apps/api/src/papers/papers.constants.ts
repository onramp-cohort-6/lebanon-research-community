// Looking up a paper's details from its DOI or arXiv id, and indexing a
// workspace's copy for search and AI (task-20); an indexing job that fails
// all its tries is copied to the dead-letter queue
export const PAPER_LOOKUP_QUEUE = 'paper-lookup';
export const PAPER_INDEX_QUEUE = 'paper-index';
export const PAPER_INDEX_DEAD_QUEUE = 'paper-index-dead';
// A new public paper's topics and takeaway (task-50). Its own queue, so a slow
// AI call never holds up the lookups that indexing waits for
export const PAPER_DESCRIBE_QUEUE = 'paper-describe';

export const PAPER_JOBS = {
  LOOKUP: 'lookup',
  INDEX: 'index',
  DEAD: 'dead',
  SWEEP: 'sweep',
  DESCRIBE: 'describe',
};

/**
 * A sweep this often re-queues lookups still PENDING after this long, such as
 * one whose job could not be queued because Redis was down (task-74).
 */
export const LOOKUP_SWEEP_EVERY_MS = 5 * 60 * 1000;
export const STUCK_LOOKUP_AFTER_MS = 5 * 60 * 1000;

/** The public catalog is filled from Crossref (DOIs) and arXiv. */
export const PAPER_LOOKUP = Symbol('PAPER_LOOKUP');

export const CROSSREF_URL = 'https://api.crossref.org/works/';
export const ARXIV_URL = 'https://export.arxiv.org/api/query?id_list=';
export const LOOKUP_TIMEOUT_MS = 10_000;
// Crossref asks API clients to say who they are; no personal address here
export const LOOKUP_USER_AGENT =
  'CedarScholar/1.0 (https://github.com/onramp-cohort-6/lebanon-research-community)';

/** The most papers a library search finds by words (task-24). */
export const KEYWORD_SEARCH_RESULTS = 20;

export const MAX_TITLE_LENGTH = 500; // paper_title_check

// Indexing (task-20)
/** arXiv's PDFs are free and open; tests use a fake (PAPER_PDF_SOURCE). */
export const PAPER_PDF_SOURCE = Symbol('PAPER_PDF_SOURCE');
export const ARXIV_PDF_URL = 'https://arxiv.org/pdf/';
export const ARXIV_PDF_TIMEOUT_MS = 60_000;
/** The largest PDF indexing reads, from the bucket or from arXiv. */
export const MAX_PAPER_PDF_BYTES = 50 * 1024 * 1024;
/** Chunks embedded in one AiService call: one ai_run row each. */
export const EMBED_GROUP = 100;
/**
 * A DOI paper waits for its abstract up to this many times, this long apart:
 * 90 s, past a lookup's worst case (3 tries of 10 s with 5 s and 10 s
 * between them, about 45 s); most lookups take about a second.
 */
export const LOOKUP_WAITS = 30;
export const LOOKUP_WAIT_MS = 3_000;
export const INDEX_PROMPT_VERSION = 'paper-index-v1';

// Search by meaning (task-21)
export const LIBRARY_SEARCH_PROMPT_VERSION = 'library-search-v1';
export const MEANING_SEARCH_RESULTS = 10; // papers
/**
 * Passages less similar than this (cosine) are not shown, so a question the
 * library cannot answer gets an empty state instead of ten poor results.
 * Set from one real paper: questions it answers scored 0.656 and up, others
 * 0.624 and down. Check it on more papers with the closest similarity that
 * MeaningSearchService logs. It belongs to EMBEDDING_MODEL.
 */
export const MEANING_SEARCH_MIN_SIMILARITY = 0.64;

export const SEARCH_UNAVAILABLE =
  'Search is not available right now. Try again in a moment.';

// One library search over both (task-105)
/** With this many papers found by words, the AI call by meaning is saved. */
export const ENOUGH_KEYWORD_RESULTS = 3;
/** How long papers already found by words wait for the search by meaning. */
export const MEANING_SEARCH_WAIT_MS = 5_000;
/**
 * How long a search with no paper found by words waits for it. Under the 15 s
 * after which the web app gives up (apps/web/lib/api.ts), so the person gets
 * our answer, not a timeout.
 */
export const MEANING_SEARCH_ONLY_WAIT_MS = 10_000;
