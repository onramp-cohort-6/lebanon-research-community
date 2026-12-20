// Two queues: looking up a paper's details from its DOI or arXiv id, and
// indexing a workspace's copy for search and AI (a stub until task-20)
export const PAPER_LOOKUP_QUEUE = 'paper-lookup';
export const PAPER_INDEX_QUEUE = 'paper-index';

export const PAPER_JOBS = {
  LOOKUP: 'lookup',
  INDEX: 'index',
};

/** The public catalog is filled from Crossref (DOIs) and arXiv. */
export const PAPER_LOOKUP = Symbol('PAPER_LOOKUP');

export const CROSSREF_URL = 'https://api.crossref.org/works/';
export const ARXIV_URL = 'https://export.arxiv.org/api/query?id_list=';
export const LOOKUP_TIMEOUT_MS = 10_000;
// Crossref asks API clients to say who they are; no personal address here
export const LOOKUP_USER_AGENT =
  'CedarScholar/1.0 (https://github.com/onramp-cohort-6/lebanon-research-community)';

export const MAX_TITLE_LENGTH = 500; // paper_title_check
