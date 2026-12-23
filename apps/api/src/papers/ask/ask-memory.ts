import type { ChatMessage } from '../../ai/ai-provider';
import {
  CHAT_TITLE_MAX,
  HISTORY_HARD_MAX,
  HISTORY_MAX,
  HISTORY_WINDOW,
} from './ask.constants';

// What a chat remembers (task-27, pure functions): the messages the rolling
// summary does not cover yet verbatim, and everything older as that summary.

export interface StoredMessage {
  id: string;
  role: 'USER' | 'ASSISTANT';
  text: string;
  status: 'READY' | 'FAILED';
}

/**
 * The messages the model may see, oldest first: each question with the READY
 * answer right after it. A FAILED answer and its question are skipped, and so
 * is a question still waiting for its answer (the one being asked now).
 * `messages` are in the order they were written.
 */
export function usableMessages(messages: StoredMessage[]): StoredMessage[] {
  const kept: StoredMessage[] = [];
  for (let i = 0; i < messages.length; i++) {
    const question = messages[i]!;
    const answer = messages[i + 1];
    if (
      question.role === 'USER' &&
      answer?.role === 'ASSISTANT' &&
      answer.status === 'READY'
    ) {
      kept.push(question, answer);
      i++;
    }
  }
  return kept;
}

export interface Memory {
  /**
   * The usable messages after the summary's last one, sent verbatim: all of
   * them until a summary covers them (at most HISTORY_HARD_MAX, so a chat
   * whose summaries keep failing stays bounded).
   */
  window: StoredMessage[];
  /**
   * The messages to fold into the summary now: empty until more than
   * HISTORY_MAX are uncovered, then all but the last HISTORY_WINDOW.
   */
  toSummarize: StoredMessage[];
}

/** `throughId` is the last message the stored summary covers, or null. */
export function planMemory(
  messages: StoredMessage[],
  throughId: string | null,
): Memory {
  const usable = usableMessages(messages);
  const covered = throughId ? usable.findIndex((m) => m.id === throughId) : -1;
  const uncovered = usable.slice(covered + 1);
  return {
    window: uncovered.slice(-HISTORY_HARD_MAX),
    toSummarize:
      uncovered.length > HISTORY_MAX
        ? uncovered.slice(0, uncovered.length - HISTORY_WINDOW)
        : [],
  };
}

export const MEMORY_INTRO = 'Summary of the earlier conversation: ';
export const MEMORY_ACK = 'Understood.';

/** The history as the model gets it: the summary first (when there is one), then the window. */
export function historyMessages(
  memory: string | null,
  window: StoredMessage[],
): ChatMessage[] {
  const history: ChatMessage[] = window.map((m) => ({
    role: m.role === 'USER' ? 'user' : 'model',
    text: m.text,
  }));
  if (memory) {
    history.unshift(
      { role: 'user', text: `${MEMORY_INTRO}${memory}` },
      { role: 'model', text: MEMORY_ACK },
    );
  }
  return history;
}

/** The member's last question in the window: the retrieval query's first half. */
export function previousQuestion(window: StoredMessage[]): string | null {
  return window.findLast((m) => m.role === 'USER')?.text ?? null;
}

/** The first question, cut at a word before CHAT_TITLE_MAX characters. */
export function chatTitle(question: string): string {
  const text = question.replace(/\s+/g, ' ').trim();
  if (text.length <= CHAT_TITLE_MAX) return text;
  const head = text.slice(0, CHAT_TITLE_MAX + 1);
  const space = head.lastIndexOf(' ');
  return (
    space > 0 ? head.slice(0, space) : text.slice(0, CHAT_TITLE_MAX)
  ).trim();
}
