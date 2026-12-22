// Ask this paper (task-27). Constants of the retrieval, the prompt and the
// conversation memory, in one place so a change to any is a reviewed one.

/** Passages sent to the model with a question (exact search, no index). */
export const ASK_PASSAGE_LIMIT = 8;

/**
 * Cosine similarity the best passage must reach before the model is asked; a
 * question below it is answered "the paper does not cover that" with no model
 * call. TO BE TUNED on real questions and real embeddings: 0.5 is a first guess.
 */
export const ASK_MIN_SIMILARITY = 0.5;

/** Change the prompt's instructions only together with this version. */
export const ASK_PROMPT_VERSION = 'v1';
export const MEMORY_PROMPT_VERSION = 'memory-v1';

export const ASK_MAX_OUTPUT_TOKENS = 2_048;
export const MEMORY_MAX_OUTPUT_TOKENS = 512;

/**
 * Messages of a chat (question and answer each count) sent verbatim as
 * history: every message the summary does not cover yet, up to HISTORY_MAX.
 * Past HISTORY_MAX, all but the last HISTORY_WINDOW are folded into the
 * summary in one call, so a chat makes one summary call every six exchanges,
 * not one per answer, and a failed summary loses nothing.
 */
export const HISTORY_WINDOW = 10;
export const HISTORY_MAX = 20;

/** A chat's title is its first question cut at a word before this length. */
export const CHAT_TITLE_MAX = 80;

export const NOT_COVERED_TEXT =
  'This paper does not seem to cover that. Try asking about its method, results or limitations.';
export const NO_POINTS = 'The model gave no usable answer. Try asking again.';
