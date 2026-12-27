// The models CedarScholar uses (ARCHITECTURE.md Decision Log, task-7).
// Code constants, not settings: changing the embedding model means
// re-embedding every stored chunk, so it is a reviewed change, never a flag.
export const CHAT_MODEL = 'gemini-3.5-flash-lite';
export const EMBEDDING_MODEL = 'gemini-embedding-001';

// Part of the column type: PaperChunk.embedding is vector(1536) (task-20),
// and each chunk records EMBEDDING_MODEL so a model change re-embeds only
// stale rows (docs/schema-review.md section 8). 1,536 is the size of the RAG
// Handbook's reference model and under pgvector's 2,000 limit for an HNSW index.
export const EMBEDDING_DIMENSIONS = 1536;

export const AI_PROVIDER = Symbol('AI_PROVIDER');

// Google's paid-tier prices in USD per million tokens, read on Dec 14, 2026
// (ai.google.dev pricing page). Thinking tokens are billed as output.
export const PRICES_PER_MILLION: Record<
  string,
  { input: number; output: number }
> = {
  [CHAT_MODEL]: { input: 0.3, output: 2.5 },
  [EMBEDDING_MODEL]: { input: 0.15, output: 0 },
};

// Present in every reading-mode prompt (task-22): the fake provider answers
// with reading points when it sees it, so tests need no model.
export const READING_OUTPUT_MARKER = 'Output: one JSON object per line';

// Present in every Ask-this-paper prompt (task-27) and in the conversation
// memory prompt: the fake provider answers in their format when it sees them.
export const ASK_OUTPUT_MARKER = 'Answer format: one JSON object per line';
export const MEMORY_OUTPUT_MARKER = 'Memory format: plain text';

// Present in the prompt that describes a public paper (task-50), likewise.
export const DESCRIBE_OUTPUT_MARKER = 'Description format: one JSON object';

/** AI questions a member may ask in one club in an hour (PROJECT_CONTEXT.md 4.6). */
export const QUESTIONS_PER_HOUR = 20;
