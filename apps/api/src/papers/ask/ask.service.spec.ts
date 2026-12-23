import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  ANSWER_CUT_SHORT,
  AiProviderError,
  type ChatRequest,
} from '../../ai/ai-provider';
import type { AiService } from '../../ai/ai.service';
import type { QuestionLimitService } from '../../ai/question-limit.service';
import type { WorkspaceScope } from '../../auth/guards/workspace.guard';
import type { PrismaService } from '../../database/prisma.service';
import type { ReaderSection } from '../indexing/paper-text';
import type { StoredMessage } from './ask-memory';
import type { Passage } from './ask-parse';
import { AskService, type AskEvent } from './ask.service';
import { NOT_COVERED_TEXT } from './ask.constants';

const scope: WorkspaceScope = {
  workspaceId: 'w1',
  userId: 'u1',
  role: 'MEMBER',
};

const sections: ReaderSection[] = [
  {
    number: '1',
    heading: 'Intro',
    isReferences: false,
    paragraphs: [
      { id: 's1p1', text: 'Cedars grow slowly.' },
      { id: 's1p2', text: 'They live long.' },
    ],
  },
];

const passage = (over: Partial<Passage> = {}): Passage => ({
  id: 'chunk-1',
  text: 'Cedars grow slowly.',
  sectionHeading: 'Intro',
  firstParagraphId: 's1p1',
  lastParagraphId: 's1p1',
  similarity: 0.9,
  ...over,
});

const line = (text: string, cite: string[]) =>
  `${JSON.stringify({ text, cite })}\n`;

const msg = (
  id: string,
  role: 'USER' | 'ASSISTANT',
  text: string,
  status: 'READY' | 'FAILED' = 'READY',
): StoredMessage => ({ id, role, text, status });

function setup(
  options: {
    paper?: object | null;
    chat?: object | null; // what finding an existing chat returns
    messages?: StoredMessage[]; // the chat's messages, the new question last
    passages?: Passage[];
    answer?: () => AsyncGenerator<string>;
    embedError?: Error;
    // The chat's last message before this question; default: an answer
    last?: { role: string; createdAt: Date } | null;
  } = {},
) {
  const paper =
    options.paper === undefined
      ? { indexStatus: 'INDEXED', readerText: sections }
      : options.paper;
  const chatRow = {
    id: 'chat-1',
    title: 'What is it?',
    memory: null,
    memoryThroughMessageId: null,
  };
  const messages = options.messages ?? [msg('m1', 'USER', 'What is it?')];
  const tx = {
    workspacePaper: { findFirst: jest.fn().mockResolvedValue(paper) },
    paperChat: {
      findFirst: jest
        .fn<Promise<unknown>, [{ where: object }]>()
        .mockResolvedValue(options.chat === undefined ? chatRow : options.chat),
      create: jest
        .fn<Promise<unknown>, [{ data: object }]>()
        .mockResolvedValue(chatRow),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    chatMessage: {
      create: jest.fn((args: { data: { role: string } }) =>
        Promise.resolve({ id: `new-${args.data.role}` }),
      ),
      findMany: jest.fn().mockResolvedValue(messages),
      findFirst: jest
        .fn()
        .mockResolvedValue(
          options.last === undefined
            ? { role: 'ASSISTANT', createdAt: new Date() }
            : options.last,
        ),
    },
    chatCitation: {
      createMany: jest
        .fn<Promise<unknown>, [{ data: object[] }]>()
        .mockResolvedValue({ count: 1 }),
    },
    $queryRaw: jest.fn().mockResolvedValue(options.passages ?? [passage()]),
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  const prisma = {
    forWorkspace: jest.fn(
      (_w: string, _u: string, work: (t: typeof tx) => unknown) => work(tx),
    ),
  };
  const embed = jest.fn(() =>
    options.embedError
      ? Promise.reject(options.embedError)
      : Promise.resolve([[0.1, 0.2]]),
  );
  const streamChat = jest.fn<AsyncGenerator<string>, [unknown, ChatRequest]>(
    options.answer ??
      async function* () {
        await Promise.resolve();
        yield line('It is slow.', ['s1p1']);
      },
  );
  const questions = {
    take: jest.fn().mockResolvedValue({ id: 'q1', remaining: 7 }),
    left: jest.fn().mockResolvedValue(6),
    giveBack: jest.fn().mockResolvedValue(undefined),
  };
  const service = new AskService(
    prisma as unknown as PrismaService,
    {
      embed,
      streamChat,
    } as unknown as AiService,
    questions as unknown as QuestionLimitService,
  );
  return { service, tx, embed, streamChat, questions };
}

/** The detached memory update runs after the stream ends: give it time. */
const settle = () => new Promise((r) => setTimeout(r, 100));

const collect = async (events: AsyncIterable<AskEvent>) => {
  const all: AskEvent[] = [];
  for await (const e of events) all.push(e);
  return all;
};

const assistantSaves = (tx: ReturnType<typeof setup>['tx']) =>
  tx.chatMessage.create.mock.calls
    .map((c) => c[0].data as Record<string, unknown>)
    .filter((d) => d.role === 'ASSISTANT');

describe('AskService.ask: before the stream', () => {
  it('404 for a paper the club does not have', async () => {
    const { service } = setup({ paper: null });
    await expect(
      service.ask(scope, 'p1', { question: 'What is it?' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('409 for a paper that is not indexed or has no text', async () => {
    for (const paper of [
      { indexStatus: 'INDEXING', readerText: sections },
      { indexStatus: 'INDEXED', readerText: [] },
    ]) {
      const { service, tx } = setup({ paper });
      await expect(
        service.ask(scope, 'p1', { question: 'What is it?' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(tx.paperChat.create).not.toHaveBeenCalled(); // no chat for it
    }
  });

  it("404 for a chat that is not the caller's or not on this paper", async () => {
    const { service, tx } = setup({ chat: null });
    await expect(
      service.ask(scope, 'p1', { question: 'What is it?', chatId: 'other' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    // The lookup names the author and the paper, not only the id
    expect(tx.paperChat.findFirst.mock.calls[0]![0].where).toEqual({
      id: 'other',
      workspacePaperId: 'p1',
      userId: 'u1',
    });
    expect(tx.chatMessage.create).not.toHaveBeenCalled();
  });
});

describe('AskService.ask: the hourly question limit (task-28)', () => {
  const question = 'What is it?';

  it('counts an answered question and says how many are left', async () => {
    const { service, questions } = setup();
    const events = await collect(await service.ask(scope, 'p1', { question }));
    expect(questions.take).toHaveBeenCalledWith(scope);
    expect(events.at(-1)).toMatchObject({ remainingQuestions: 6 });
    expect(questions.giveBack).not.toHaveBeenCalled();
  });

  it('saves nothing and asks no model once no question is left', async () => {
    const { service, questions, tx, embed } = setup();
    const refusal = new Error('no question left');
    questions.take.mockRejectedValue(refusal);
    await expect(service.ask(scope, 'p1', { question })).rejects.toBe(refusal);
    expect(tx.paperChat.create).not.toHaveBeenCalled();
    expect(embed).not.toHaveBeenCalled();
  });

  it.each([
    ['a paper that is not there', { paper: null }],
    [
      'a paper still being read',
      { paper: { indexStatus: 'INDEXING', readerText: sections } },
    ],
  ])('gives the question back for %s', async (_name, options) => {
    const { service, questions } = setup(options);
    await expect(service.ask(scope, 'p1', { question })).rejects.toThrow();
    expect(questions.giveBack).toHaveBeenCalledWith(scope, 'q1');
  });

  it.each([
    ['the embedding fails', { embedError: new Error('down') }],
    [
      'the answer stops half way',
      {
        answer: async function* () {
          await Promise.resolve();
          yield line('Half an answer.', ['s1p1']);
          throw new AiProviderError('ERROR', ANSWER_CUT_SHORT);
        },
      },
    ],
    [
      'no point is usable',
      {
        answer: async function* () {
          await Promise.resolve();
          yield 'not json\n';
        },
      },
    ],
  ])('gives the question back when %s', async (_name, options) => {
    const { service, questions } = setup(options);
    const events = await collect(await service.ask(scope, 'p1', { question }));
    expect(events.at(-1)!.type).toBe('error');
    expect(questions.giveBack).toHaveBeenCalledTimes(1);
    expect(questions.giveBack).toHaveBeenCalledWith(scope, 'q1');
  });
});

describe('AskService.ask: the chat', () => {
  it('starts a chat titled by the question, saves it, and tells the reader its id first', async () => {
    const { service, tx } = setup();
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    expect(tx.paperChat.create.mock.calls[0]![0].data).toMatchObject({
      workspaceId: 'w1',
      userId: 'u1',
      scope: 'PAPER',
      workspacePaperId: 'p1',
      title: 'What is it?',
    });
    expect(tx.chatMessage.create.mock.calls[0]![0].data).toMatchObject({
      role: 'USER',
      text: 'What is it?',
    });
    expect(events[0]).toEqual({
      type: 'chat',
      chatId: 'chat-1',
      title: 'What is it?',
    });
    expect(events.at(-1)).toMatchObject({
      type: 'done',
      chatId: 'chat-1',
      messageId: 'new-ASSISTANT',
      grounded: true,
    });
  });

  it('continues an existing chat without creating one', async () => {
    const { service, tx } = setup();
    await collect(
      await service.ask(scope, 'p1', {
        question: 'And why?',
        chatId: 'chat-1',
      }),
    );
    expect(tx.paperChat.create).not.toHaveBeenCalled();
    expect(tx.paperChat.findFirst).toHaveBeenCalled();
    // The chat row is locked for the turn
    const lock = (tx.$queryRaw.mock.calls[0] as unknown as [string[]])[0].join(
      '?',
    );
    expect(lock).toContain('FOR UPDATE');
  });

  it('refuses a second question while the first is still being answered', async () => {
    const { service, tx, streamChat } = setup({
      last: { role: 'USER', createdAt: new Date() },
    });
    await expect(
      service.ask(scope, 'p1', { question: 'And why?', chatId: 'chat-1' }),
    ).rejects.toThrow(
      'Wait for the answer to your last question, then ask the next one.',
    );
    expect(tx.chatMessage.create).not.toHaveBeenCalled();
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('lets a question through when the one before it was left unanswered by a crash', async () => {
    const { service, tx } = setup({
      last: { role: 'USER', createdAt: new Date(Date.now() - 10 * 60_000) },
    });
    await collect(
      await service.ask(scope, 'p1', {
        question: 'And why?',
        chatId: 'chat-1',
      }),
    );
    expect(tx.chatMessage.create).toHaveBeenCalled();
  });
});

describe('AskService.ask: answering', () => {
  it('searches this paper only, with the workspace named in the query', async () => {
    const { service, tx } = setup();
    await collect(await service.ask(scope, 'p1', { question: 'What is it?' }));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const [strings, ...values] = tx.$queryRaw.mock.calls[0] as unknown as [
      string[],
      ...unknown[],
    ];
    const sql = strings.join('?');
    expect(sql).toContain('"workspace_id" = ');
    expect(sql).toContain('"workspace_paper_id" = ');
    expect(sql).toContain('LIMIT');
    expect(values).toContain('w1');
    expect(values).toContain('p1');
  });

  it('embeds the question alone when the chat has no earlier turn', async () => {
    const { service, embed } = setup();
    await collect(await service.ask(scope, 'p1', { question: 'What is it?' }));
    expect(embed).toHaveBeenCalledTimes(1);
    expect(embed.mock.calls[0]).toEqual([
      expect.objectContaining({ feature: 'PAPER_QUESTION', userId: 'u1' }),
      ['What is it?'],
      'query',
    ]);
  });

  it('embeds the previous question with the new one, so a follow-up finds its passages', async () => {
    const { service, embed, streamChat } = setup({
      messages: [
        msg('m1', 'USER', 'What is the method?'),
        msg('m2', 'ASSISTANT', 'Attention only.'),
        msg('m3', 'USER', 'and its limitations?'),
      ],
    });
    await collect(
      await service.ask(scope, 'p1', {
        question: 'and its limitations?',
        chatId: 'chat-1',
      }),
    );
    expect((embed.mock.calls[0] as unknown[])[1]).toEqual([
      'What is the method?\nand its limitations?',
    ]);
    // The first exchange is in the prompt, before the new question
    const request = streamChat.mock.calls[0]![1];
    expect(request.messages.map((m) => m.text).slice(0, 2)).toEqual([
      'What is the method?',
      'Attention only.',
    ]);
    expect(request.messages.at(-1)!.text).toContain('and its limitations?');
  });

  it('streams the points, drops citations outside the passages, and saves them with their chunk', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('A claim.', ['s1p1', 's99p99', 's1p2']);
        yield 'not json\n';
        yield line('Another.', ['s99p99']);
      },
    });
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    const points = events.filter((e) => e.type === 'point');
    expect(points).toHaveLength(2);
    expect(points[0]).toEqual({
      type: 'point',
      point: {
        text: 'A claim.',
        citations: [{ sectionNumber: '1', paragraphId: 's1p1' }],
      },
    });
    expect(events.at(-1)).toMatchObject({ type: 'done', grounded: true });
    expect(tx.chatCitation.createMany.mock.calls[0]![0].data).toEqual([
      expect.objectContaining({
        workspaceId: 'w1',
        userId: 'u1',
        messageId: 'new-ASSISTANT',
        workspacePaperId: 'p1',
        chunkId: 'chunk-1',
        sectionNumber: '1',
        paragraphId: 's1p1',
        position: 0,
      }),
    ]);
    const [saved] = assistantSaves(tx);
    expect(saved).toMatchObject({ status: 'READY', grounded: true });
  });

  it('an answer with no valid citation is saved as not grounded', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('The paper does not answer this.', []);
      },
    });
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    expect(events.at(-1)).toMatchObject({ type: 'done', grounded: false });
    expect(assistantSaves(tx)[0]).toMatchObject({ grounded: false });
    expect(tx.chatCitation.createMany).not.toHaveBeenCalled();
  });
});

describe('AskService.ask: a question the paper does not cover', () => {
  it.each([
    ['below the floor', [passage({ similarity: 0.2 })]],
    ['with no passage at all', []],
  ])(
    '%s: no model call, not grounded, saved and streamed',
    async (_name, passages) => {
      const { service, tx, streamChat } = setup({ passages });
      const events = await collect(
        await service.ask(scope, 'p1', { question: 'What is it?' }),
      );
      expect(streamChat).not.toHaveBeenCalled();
      expect(events.map((e) => e.type)).toEqual(['chat', 'point', 'done']);
      expect(events[1]).toEqual({
        type: 'point',
        point: { text: NOT_COVERED_TEXT, citations: [] },
      });
      expect(events[2]).toMatchObject({ type: 'done', grounded: false });
      expect(assistantSaves(tx)[0]).toMatchObject({
        grounded: false,
        status: 'READY',
      });
      expect(tx.chatCitation.createMany).not.toHaveBeenCalled();
    },
  );
});

describe('AskService.ask: failure', () => {
  it('saves a FAILED answer, tells the reader, and keeps the question', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('Half an answer.', ['s1p1']);
        throw new AiProviderError('ERROR', ANSWER_CUT_SHORT);
      },
    });
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    const last = events.at(-1)!;
    expect(last).toEqual({
      type: 'error',
      message: 'The answer stopped before the end. Try again.',
    });
    expect(events.map((e) => e.type)).not.toContain('done');
    const [failed] = assistantSaves(tx);
    expect(failed).toMatchObject({ status: 'FAILED', grounded: null });
    expect(failed!.points).toEqual([
      { text: 'The answer stopped before the end. Try again.', citations: [] },
    ]);
    // The question was saved before the model was asked, and stays
    expect(tx.chatMessage.create.mock.calls[0]![0].data.role).toBe('USER');
  });

  it('an embedding failure is a FAILED answer too, with a generic message', async () => {
    const { service, tx, streamChat } = setup({
      embedError: new Error('boom: secret detail'),
    });
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    expect(streamChat).not.toHaveBeenCalled();
    const last = events.at(-1) as { type: string; message: string };
    expect(last.type).toBe('error');
    expect(last.message).not.toContain('secret');
    expect(assistantSaves(tx)[0]).toMatchObject({ status: 'FAILED' });
  });

  it('an answer with no usable point is a FAILED answer', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield 'sorry, no JSON here\n';
      },
    });
    const events = await collect(
      await service.ask(scope, 'p1', { question: 'What is it?' }),
    );
    expect(events.at(-1)!.type).toBe('error');
    expect(assistantSaves(tx)[0]).toMatchObject({ status: 'FAILED' });
  });
});

describe('AskService.ask: the conversation memory', () => {
  const twenty = (): StoredMessage[] =>
    Array.from({ length: 10 }, (_, i) => [
      msg(`q${i}`, 'USER', `question ${i}`),
      msg(`a${i}`, 'ASSISTANT', `answer ${i}`),
    ]).flat();

  it('folds the messages that slid out of the window into a summary, once', async () => {
    const { service, tx, streamChat } = setup({
      messages: [...twenty(), msg('q10', 'USER', 'question 10')],
    });
    tx.chatMessage.findMany
      .mockResolvedValueOnce([...twenty(), msg('q10', 'USER', 'question 10')])
      .mockResolvedValue([
        ...twenty(),
        msg('q10', 'USER', 'question 10'),
        msg('a10', 'ASSISTANT', 'answer 10'),
      ]);
    streamChat.mockImplementation((_c, request) =>
      (async function* () {
        await Promise.resolve();
        yield request.system.includes('Memory format')
          ? 'A summary.'
          : line('It is slow.', ['s1p1']);
      })(),
    );
    await collect(
      await service.ask(scope, 'p1', {
        question: 'question 10',
        chatId: 'chat-1',
      }),
    );
    await settle();
    const memoryCall = streamChat.mock.calls.find(([, request]) =>
      request.system.includes('Memory format'),
    );
    expect(memoryCall![0]).toMatchObject({
      feature: 'PAPER_QUESTION',
      promptVersion: 'memory-v1',
    });
    expect(memoryCall![1].messages[0]!.text).toContain('question 0');
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const [strings, ...values] = tx.$executeRaw.mock.calls[0] as unknown as [
      string[],
      ...unknown[],
    ];
    expect(strings.join('?')).toContain('IS NOT DISTINCT FROM'); // the guard against an older run
    expect(
      streamChat.mock.calls.filter(([, r]) =>
        r.system.includes('Memory format'),
      ),
    ).toHaveLength(1);
    expect(values).toContain('A summary.');
    expect(values).toContain('a5'); // 22 messages: all but the last 10 folded in, through a5
  });

  it('makes no summary call while the chat is short', async () => {
    const { service, streamChat } = setup();
    await collect(await service.ask(scope, 'p1', { question: 'What is it?' }));
    await settle();
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it('writes one summary at a time per chat, before paying for a second', async () => {
    const { service, tx, streamChat } = setup();
    tx.chatMessage.findMany.mockResolvedValue([
      ...twenty(),
      msg('q10', 'USER', 'question 10'),
      msg('a10', 'ASSISTANT', 'answer 10'),
    ]);
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    streamChat.mockImplementation(() =>
      (async function* () {
        await gate;
        yield 'A summary.';
      })(),
    );
    const internal = service as unknown as {
      remember: (s: typeof scope, chatId: string) => Promise<void>;
    };
    const remember = (s: typeof scope, chatId: string) =>
      internal.remember(s, chatId);
    // Two answers finish while the first summary is still being written
    const first = remember(scope, 'chat-1');
    const second = remember(scope, 'chat-1');
    await settle();
    release();
    await Promise.all([first, second]);
    expect(streamChat).toHaveBeenCalledTimes(1);
    // Released afterwards: a later answer can summarize again
    await remember(scope, 'chat-1');
    expect(streamChat).toHaveBeenCalledTimes(2);
  });

  it('a failed summary only logs: the answer was already sent', async () => {
    const { service, tx, streamChat } = setup({
      messages: [...twenty(), msg('q10', 'USER', 'question 10')],
    });
    tx.chatMessage.findMany
      .mockResolvedValueOnce([...twenty(), msg('q10', 'USER', 'question 10')])
      .mockResolvedValue([
        ...twenty(),
        msg('q10', 'USER', 'question 10'),
        msg('a10', 'ASSISTANT', 'answer 10'),
      ]);
    streamChat.mockImplementation((_c, request) =>
      (async function* () {
        await Promise.resolve();
        if (request.system.includes('Memory format')) throw new Error('down');
        yield line('It is slow.', ['s1p1']);
      })(),
    );
    const events = await collect(
      await service.ask(scope, 'p1', {
        question: 'question 10',
        chatId: 'chat-1',
      }),
    );
    await settle();
    expect(events.at(-1)!.type).toBe('done');
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
});
