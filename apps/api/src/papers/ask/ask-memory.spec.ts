import {
  MEMORY_ACK,
  MEMORY_INTRO,
  chatTitle,
  historyMessages,
  planMemory,
  previousQuestion,
  usableMessages,
  type StoredMessage,
} from './ask-memory';

let n = 0;
const q = (text: string): StoredMessage => ({
  id: `m${++n}`,
  role: 'USER',
  text,
  status: 'READY',
});
const a = (
  text: string,
  status: 'READY' | 'FAILED' = 'READY',
): StoredMessage => ({
  id: `m${++n}`,
  role: 'ASSISTANT',
  text,
  status,
});
/** `pairs` question-and-answer pairs, numbered from 1. */
const chat = (pairs: number): StoredMessage[] =>
  Array.from({ length: pairs }, (_, i) => [
    q(`q${i + 1}`),
    a(`a${i + 1}`),
  ]).flat();

describe('usableMessages', () => {
  it('keeps each question with its READY answer', () => {
    const messages = chat(2);
    expect(usableMessages(messages)).toEqual(messages);
  });

  it('skips a FAILED answer and the question it belongs to', () => {
    const messages = [
      q('q1'),
      a('a1'),
      q('bad'),
      a('failed', 'FAILED'),
      q('q3'),
      a('a3'),
    ];
    expect(usableMessages(messages).map((m) => m.text)).toEqual([
      'q1',
      'a1',
      'q3',
      'a3',
    ]);
  });

  it('skips the question being asked now, which has no answer yet', () => {
    const messages = [...chat(1), q('now')];
    expect(usableMessages(messages).map((m) => m.text)).toEqual(['q1', 'a1']);
  });
});

describe('planMemory', () => {
  it('sends everything verbatim up to 20 messages, with no summary call', () => {
    const messages = chat(10); // 20 messages
    const plan = planMemory(messages, null);
    expect(plan.window).toEqual(messages);
    expect(plan.toSummarize).toEqual([]);
  });

  it('past 20 messages, folds all but the last 10 into the summary', () => {
    const messages = chat(11); // 22 messages
    const plan = planMemory(messages, null);
    expect(plan.toSummarize.map((m) => m.text)).toEqual(
      messages.slice(0, 12).map((m) => m.text),
    );
    // Until that summary is saved, the window still holds all 22
    expect(plan.window).toEqual(messages);
  });

  it('after a summary, sends only what it does not cover, and waits for 20 more', () => {
    const messages = chat(11);
    const covered = planMemory(messages, messages[11]!.id); // through a6
    expect(covered.window.map((m) => m.text)).toEqual(
      messages.slice(12).map((m) => m.text),
    );
    expect(covered.toSummarize).toEqual([]);
    const longer = [...messages, ...chat(5)]; // 10 + 10 uncovered
    expect(planMemory(longer, messages[11]!.id).toSummarize).toEqual([]);
    const past = [...longer, ...chat(1)]; // 22 uncovered: fold again
    expect(planMemory(past, messages[11]!.id).toSummarize).toHaveLength(12);
  });

  it('never drops a message when a summary failed: the window holds every uncovered one', () => {
    const messages = chat(11); // 22 messages, the summary failed
    const plan = planMemory(messages, null);
    expect(plan.window).toHaveLength(22);
    expect(plan.window[0]!.text).toBe('q1'); // the first exchange is still there
    expect(plan.toSummarize).toHaveLength(12); // and the next answer tries again
  });

  it('bounds a chat whose summaries keep failing at 60 messages', () => {
    const messages = chat(40); // 80 messages, no summary ever saved
    const plan = planMemory(messages, null);
    expect(plan.window).toEqual(messages.slice(-60));
  });

  it('counts READY messages only: failed turns never reach the trigger', () => {
    const messages = [
      ...chat(10),
      q('bad'),
      a('failed', 'FAILED'),
      q('also bad'),
      a('failed', 'FAILED'),
    ];
    expect(planMemory(messages, null).toSummarize).toEqual([]);
  });
});

describe('historyMessages', () => {
  it('is the window as user and model messages', () => {
    const history = historyMessages(null, chat(1));
    expect(history).toEqual([
      { role: 'user', text: 'q1' },
      { role: 'model', text: 'a1' },
    ]);
  });

  it('starts with the summary and an acknowledgement when there is one', () => {
    const history = historyMessages('The member asked about cedars.', chat(1));
    expect(history.slice(0, 2)).toEqual([
      { role: 'user', text: `${MEMORY_INTRO}The member asked about cedars.` },
      { role: 'model', text: MEMORY_ACK },
    ]);
    expect(history).toHaveLength(4);
  });

  it('alternates user and model, so the question can follow', () => {
    const roles = historyMessages('memory', chat(3)).map((m) => m.role);
    roles.forEach((role, i) =>
      expect(role).toBe(i % 2 === 0 ? 'user' : 'model'),
    );
  });
});

describe('previousQuestion', () => {
  it('is the last question of the window, or null for a first question', () => {
    expect(previousQuestion(chat(3))).toBe('q3');
    expect(previousQuestion([])).toBeNull();
  });
});

describe('chatTitle', () => {
  it('is a short question as it is', () => {
    expect(chatTitle('  What is the method? ')).toBe('What is the method?');
  });

  it('cuts a long question on a word boundary under 80 characters', () => {
    const question = 'word '.repeat(40);
    const title = chatTitle(question);
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.endsWith('word')).toBe(true);
  });

  it('cuts a single long word at 80 characters', () => {
    expect(chatTitle('x'.repeat(200))).toHaveLength(80);
  });
});
