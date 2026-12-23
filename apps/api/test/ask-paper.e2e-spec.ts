import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AskChatEvent,
  AskPaperResponse,
  AskPointEvent,
  PaperChatListResponse,
  PaperChatResponse,
} from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import {
  AI_PROVIDER,
  ASK_OUTPUT_MARKER,
  EMBEDDING_MODEL,
  MEMORY_OUTPUT_MARKER,
} from '../src/ai/ai.constants';
import { FakeAiProvider, fakeVector } from '../src/ai/fake.provider';
import { PrismaService } from '../src/database/prisma.service';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// Ask this paper through the real API and Postgres (task-27). The AI is the
// fake provider: its embedding puts texts that share words close together, and
// its ask answer cites the first paragraph of the passages it is given (plus
// one paragraph that is not there, which must be dropped).
jest.setTimeout(30_000);

interface SseEvent {
  event: string;
  data: unknown;
}

const parseSse = (text: string): SseEvent[] =>
  text
    .split('\n\n')
    .filter((block) => block.includes('event: '))
    .map((block) => ({
      event: /^event: (.*)$/m.exec(block)![1]!,
      data: JSON.parse(/^data: (.*)$/m.exec(block)![1]!) as unknown,
    }));

const QUESTION = 'cedar trees grow slowly ring widths';
const FOLLOW_UP = 'and its limitations?'; // shares no word with the paper

describe('Ask this paper (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const OTHER_CLUB = `SECRETOTHERCLUB${run}`;
  const OTHER_PAPER = `SECRETOTHERPAPER${run}`;

  const sections = [
    {
      number: '1',
      heading: 'Introduction',
      isReferences: false,
      paragraphs: [
        { id: 's1p1', text: 'Cedar trees grow slowly.' },
        { id: 's1p2', text: 'We measure ring widths.' },
      ],
    },
    {
      number: '2',
      heading: 'Method',
      isReferences: false,
      paragraphs: [{ id: 's2p1', text: 'We count rings on 40 trees.' }],
    },
  ];

  const person = async (label: string) => {
    const u = await prisma.user.create({
      data: {
        email: `${label}-${run}@ask-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = u.id;
    const session = await app.get(SessionService).createSession(u.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (label: string, members: string[]) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `ask-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    ids[label] = w.id;
    await prisma.membership.createMany({
      data: members.map((who) => ({
        workspaceId: w.id,
        userId: ids[who]!,
        role: 'MEMBER',
      })),
    });
  };
  // A paper in a club, with embedded chunks (the owner writes them: RLS)
  const paperIn = async (
    clubLabel: string,
    key: string,
    options: { indexed?: boolean; chunkText?: string } = {},
  ) => {
    const p = await prisma.paper.create({
      data: { title: `Cedar ${key} ${run}`, doi: `10.1000/ask-${run}-${key}` },
    });
    const wp = await prisma.workspacePaper.create({
      data: {
        workspaceId: ids[clubLabel]!,
        paperId: p.id,
        ...(options.indexed === false
          ? { indexStatus: 'INDEXING' }
          : {
              indexStatus: 'INDEXED',
              indexSource: 'PDF',
              readerText: sections,
            }),
      },
    });
    ids[`paper-${key}`] = wp.id;
    const chunks = [
      {
        text:
          options.chunkText ??
          'Cedar trees grow slowly. We measure ring widths.',
        first: 's1p1',
        last: 's1p2',
      },
      { text: 'We count rings on 40 trees.', first: 's2p1', last: 's2p1' },
    ];
    for (const [position, c] of chunks.entries()) {
      const vector = `[${fakeVector(c.text).join(',')}]`;
      await prisma.$executeRaw`
        INSERT INTO paper_chunk (id, workspace_id, workspace_paper_id, position,
          section_heading, first_paragraph_id, last_paragraph_id, text,
          token_count, embedding, embedding_model)
        VALUES (uuidv7(), ${ids[clubLabel]!}::uuid, ${wp.id}::uuid, ${position},
          'Section', ${c.first}, ${c.last}, ${c.text}, 10,
          ${vector}::vector, ${EMBEDDING_MODEL})`;
    }
    return wp.id;
  };

  const askUrl = (clubLabel: string, paperId: string) =>
    `/workspaces/${ids[clubLabel]}/papers/${paperId}`;
  const ask = (
    who: string,
    clubLabel: string,
    paperId: string,
    body: { question: string; chatId?: string },
  ) =>
    request(app.getHttpServer())
      .post(`${askUrl(clubLabel, paperId)}/ask`)
      .set('Cookie', cookies[who]!)
      .send(body)
      .buffer(true)
      .parse((res, done) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => done(null, data));
      });
  const stream = async (
    who: string,
    clubLabel: string,
    paperId: string,
    body: { question: string; chatId?: string },
  ) => {
    const res = await ask(who, clubLabel, paperId, body).expect(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    return parseSse(res.body as string);
  };
  const get = (who: string, url: string) =>
    request(app.getHttpServer()).get(url).set('Cookie', cookies[who]!);
  const askCalls = () =>
    FakeAiProvider.chatRequests.filter((r) =>
      r.system.includes(ASK_OUTPUT_MARKER),
    );
  const memoryCalls = () =>
    FakeAiProvider.chatRequests.filter((r) =>
      r.system.includes(MEMORY_OUTPUT_MARKER),
    );
  const chatIdOf = (events: SseEvent[]) =>
    (events[0]!.data as AskChatEvent).chatId;
  const until = async <T>(look: () => Promise<T | null>): Promise<T> => {
    for (let i = 0; i < 100; i++) {
      const found = await look();
      if (found) return found;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('timed out waiting');
  };

  beforeAll(async () => {
    // Never Gemini, even with a key in the environment
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AI_PROVIDER)
      .useValue(new FakeAiProvider())
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();

    for (const label of ['mona', 'mira', 'bilal']) await person(label);
    await club('A', ['mona', 'mira']);
    await club('B', ['bilal']);
    await paperIn('A', 'a');
    await paperIn('A', 'unread', { indexed: false });
    // Same words as the question, but another paper of the same club, and the
    // same paper's twin in another club: neither may reach A's prompt
    await paperIn('A', 'other', { chunkText: `${QUESTION} ${OTHER_PAPER}` });
    await paperIn('B', 'b', { chunkText: `${QUESTION} ${OTHER_CLUB}` });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `ask-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/ask-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.mona!, ids.mira!, ids.bilal!] } },
    });
    await app.close();
  });

  it('answers a first question as chat, point and done events, with valid citations, and saves it (AC 1)', async () => {
    const events = await stream('mona', 'A', ids['paper-a']!, {
      question: QUESTION,
    });
    expect(events.map((e) => e.event)).toEqual([
      'chat',
      'point',
      'point',
      'point',
      'done',
    ]);
    const chat = events[0]!.data as AskChatEvent;
    expect(chat.title).toBe(QUESTION);
    // Two points cite a passage that was retrieved; the third cited s99p99,
    // which was dropped, so it has no citation
    const points = events
      .filter((e) => e.event === 'point')
      .map((e) => (e.data as AskPointEvent).point);
    expect(points.map((p) => p.citations)).toEqual([
      [{ sectionNumber: '1', paragraphId: 's1p1' }],
      [{ sectionNumber: '1', paragraphId: 's1p1' }],
      [],
    ]);
    const done = events.at(-1)!.data as AskPaperResponse;
    expect(done.chatId).toBe(chat.chatId);
    expect(done.grounded).toBe(true);
    expect(JSON.stringify(events)).not.toContain('s99p99');

    // Saved: the chat, a question and an answer, and a citation per point
    expect(
      await prisma.paperChat.findUnique({ where: { id: chat.chatId } }),
    ).toMatchObject({
      userId: ids.mona,
      workspaceId: ids.A,
      workspacePaperId: ids['paper-a'],
      scope: 'PAPER',
      title: QUESTION,
    });
    const messages = await prisma.chatMessage.findMany({
      where: { chatId: chat.chatId },
      orderBy: { createdAt: 'asc' },
    });
    expect(messages.map((m) => [m.role, m.status])).toEqual([
      ['USER', 'READY'],
      ['ASSISTANT', 'READY'],
    ]);
    expect(messages[1]).toMatchObject({ id: done.messageId, grounded: true });
    const citations = await prisma.chatCitation.findMany({
      where: { messageId: done.messageId },
      orderBy: { position: 'asc' },
    });
    expect(citations.map((c) => [c.paragraphId, c.sectionNumber])).toEqual([
      ['s1p1', '1'],
      ['s1p1', '1'],
    ]);
    expect(citations.every((c) => c.chunkId && c.userId === ids.mona)).toBe(
      true,
    );
    expect(
      await prisma.paperChunk.count({
        where: {
          id: { in: citations.map((c) => c.chunkId!) },
          workspacePaperId: ids['paper-a'],
        },
      }),
    ).toBe(1);
  });

  it('a follow-up with chatId has the first exchange in its prompt and still finds its passages', async () => {
    const first = await stream('mona', 'A', ids['paper-a']!, {
      question: QUESTION,
    });
    const chatId = chatIdOf(first);
    const events = await stream('mona', 'A', ids['paper-a']!, {
      question: FOLLOW_UP,
      chatId,
    });
    expect(events.map((e) => e.event)).toEqual([
      'chat',
      'point',
      'point',
      'point',
      'done',
    ]);
    // The follow-up shares no word with the paper: it was found through the
    // previous question, so it is answered and grounded, not "not covered"
    expect((events.at(-1)!.data as AskPaperResponse).grounded).toBe(true);
    const prompt = askCalls().at(-1)!;
    expect(prompt.messages.map((m) => m.role)).toEqual([
      'user',
      'model',
      'user',
    ]);
    expect(prompt.messages[0]!.text).toBe(QUESTION);
    expect(prompt.messages[1]!.text).toContain('Fake answer, first point.');
    expect(prompt.messages[2]!.text).toContain(`Question: ${FOLLOW_UP}`);
    expect(await prisma.chatMessage.count({ where: { chatId } })).toBe(4);
  });

  it('takes one question at a time per chat, so each answer stays with its question', async () => {
    const first = await stream('mona', 'A', ids['paper-a']!, {
      question: QUESTION,
    });
    const chatId = chatIdOf(first);
    // A question still waiting for its answer (another tab, a double click)
    const waiting = await prisma.chatMessage.create({
      data: {
        workspaceId: ids.A!,
        userId: ids.mona!,
        chatId,
        role: 'USER',
        text: 'a question still being answered',
      },
    });
    const before = askCalls().length;
    const refused = await ask('mona', 'A', ids['paper-a']!, {
      question: FOLLOW_UP,
      chatId,
    }).expect(409);
    // ask() reads the body as text, for the stream
    expect(
      (JSON.parse(refused.body as string) as { message: string }).message,
    ).toBe('Wait for the answer to your last question, then ask the next one.');
    expect(askCalls().length).toBe(before);
    expect(await prisma.chatMessage.count({ where: { chatId } })).toBe(3);

    // Left unanswered by a crash five minutes ago: it no longer blocks the chat
    await prisma.$executeRaw`UPDATE chat_message SET created_at = now() - interval '6 minutes' WHERE id = ${waiting.id}::uuid`;
    const events = await stream('mona', 'A', ids['paper-a']!, {
      question: FOLLOW_UP,
      chatId,
    });
    expect(events.at(-1)!.event).toBe('done');
  });

  it('remembers the older turns of a long chat as a summary, and the next prompt starts with it', async () => {
    const first = await stream('mira', 'A', ids['paper-a']!, {
      question: QUESTION,
    });
    const chatId = chatIdOf(first);
    for (let i = 2; i <= 11; i++) {
      await stream('mira', 'A', ids['paper-a']!, {
        question: `${QUESTION} ${i}`,
        chatId,
      });
    }
    // 22 READY messages: the summary runs after the eleventh answer
    const chat = await until(async () => {
      const row = await prisma.paperChat.findUnique({ where: { id: chatId } });
      return row?.memory ? row : null;
    });
    expect(chat.memory).toBe(
      'The member asked about the paper and learned its main findings.',
    );
    expect(memoryCalls().length).toBeGreaterThan(0);
    const messages = await prisma.chatMessage.findMany({
      where: { chatId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(chat.memoryThroughMessageId).toBe(messages[11]!.id); // the first six pairs folded in

    await stream('mira', 'A', ids['paper-a']!, {
      question: `${QUESTION} 7`,
      chatId,
    });
    const prompt = askCalls().at(-1)!;
    expect(prompt.messages[0]!.text).toBe(
      `Summary of the earlier conversation: ${chat.memory}`,
    );
    expect(prompt.messages[1]!.role).toBe('model');
    // The summary, then the 10 messages it does not cover, then the question
    expect(prompt.messages).toHaveLength(2 + 10 + 1);
  });

  it('retrieval is filtered by workspace and by paper (AC 2)', async () => {
    const before = askCalls().length;
    await stream('mona', 'A', ids['paper-a']!, { question: QUESTION });
    const prompts = askCalls().slice(before);
    expect(prompts).toHaveLength(1);
    const text = JSON.stringify(prompts[0]);
    expect(text).toContain('Cedar trees grow slowly.');
    expect(text).not.toContain(OTHER_CLUB);
    expect(text).not.toContain(OTHER_PAPER);
    // The other paper does get its own chunks, in its own prompt
    await stream('mona', 'A', ids['paper-other']!, { question: QUESTION });
    const own = JSON.stringify(askCalls().at(-1));
    expect(own).toContain(OTHER_PAPER);
    expect(own).not.toContain(OTHER_CLUB);
  });

  it('a question the paper is not close to makes no model call and is not grounded (AC 3)', async () => {
    const before = FakeAiProvider.chatRequests.length;
    const events = await stream('mona', 'A', ids['paper-a']!, {
      question: 'quantum banana submarine',
    });
    expect(FakeAiProvider.chatRequests.length).toBe(before);
    expect(events.map((e) => e.event)).toEqual(['chat', 'point', 'done']);
    const done = events.at(-1)!.data as AskPaperResponse;
    expect(done.grounded).toBe(false);
    expect(done.points[0]!.text).toContain('does not seem to cover that');
    expect(done.points[0]!.citations).toEqual([]);
    const saved = await prisma.chatMessage.findUnique({
      where: { id: done.messageId },
    });
    expect(saved).toMatchObject({ grounded: false, status: 'READY' });
  });

  it('a chat is visible to its author only (AC 4)', async () => {
    const events = await stream('mona', 'A', ids['paper-a']!, {
      question: `${QUESTION} private`,
    });
    const chatId = chatIdOf(events);
    const chatUrl = `${askUrl('A', ids['paper-a']!)}/chats/${chatId}`;

    // Mira is in the same club, and sees none of it
    await get('mira', chatUrl).expect(404);
    await request(app.getHttpServer())
      .delete(chatUrl)
      .set('Cookie', cookies.mira!)
      .expect(404);
    const list = await get(
      'mira',
      `${askUrl('A', ids['paper-a']!)}/chats`,
    ).expect(200);
    expect(
      (list.body as PaperChatListResponse).some((c) => c.id === chatId),
    ).toBe(false);
    const asked = await ask('mira', 'A', ids['paper-a']!, {
      question: QUESTION,
      chatId,
    });
    expect(asked.status).toBe(404);
    expect(asked.headers['content-type']).toContain('application/json');

    // A non-member of the club sees nothing either
    await get('bilal', chatUrl.replace(ids.A!, ids.A!)).expect(404);
    expect(
      (await ask('bilal', 'A', ids['paper-a']!, { question: QUESTION, chatId }))
        .status,
    ).toBe(404);

    // Still there for its author, and nothing was added by the refused asks
    await get('mona', chatUrl).expect(200);
    expect(await prisma.chatMessage.count({ where: { chatId } })).toBe(2);

    // The database enforces it too: as Mira (a member), the rows are invisible
    const asMira = await app
      .get(PrismaService)
      .forWorkspace(ids.A!, ids.mira!, (tx) =>
        tx.chatMessage.count({ where: { chatId } }),
      );
    expect(asMira).toBe(0);
  });

  it('lists my chats newest first, opens one with its messages, and deletes it', async () => {
    const paperId = await paperIn('A', 'lists');
    const one = chatIdOf(
      await stream('mona', 'A', paperId, { question: QUESTION }),
    );
    const two = chatIdOf(
      await stream('mona', 'A', paperId, { question: `${QUESTION} two` }),
    );
    // A new question in the first chat moves it to the top
    await stream('mona', 'A', paperId, { question: FOLLOW_UP, chatId: one });

    const list = await get('mona', `${askUrl('A', paperId)}/chats`).expect(200);
    const chats = list.body as PaperChatListResponse;
    expect(chats.map((c) => c.id)).toEqual([one, two]);
    expect(chats.map((c) => c.messageCount)).toEqual([4, 2]);
    expect(chats[1]!.title).toBe(`${QUESTION} two`);

    const opened = await get(
      'mona',
      `${askUrl('A', paperId)}/chats/${one}`,
    ).expect(200);
    const chat = opened.body as PaperChatResponse;
    expect(chat.messages.map((m) => m.role)).toEqual([
      'USER',
      'ASSISTANT',
      'USER',
      'ASSISTANT',
    ]);
    expect(chat.messages[0]).toMatchObject({ text: QUESTION, status: 'READY' });
    expect(chat.messages[1]).toMatchObject({ grounded: true, status: 'READY' });
    expect(chat.messages[1]!.points!.length).toBe(3);
    expect(chat.messages[1]!.text).toBeUndefined();

    // Another paper's id with this chat id: not found
    await get('mona', `${askUrl('A', ids['paper-a']!)}/chats/${one}`).expect(
      404,
    );

    await request(app.getHttpServer())
      .delete(`${askUrl('A', paperId)}/chats/${one}`)
      .set('Cookie', cookies.mona!)
      .expect(204);
    await get('mona', `${askUrl('A', paperId)}/chats/${one}`).expect(404);
    expect(await prisma.chatMessage.count({ where: { chatId: one } })).toBe(0);
    const after = await get('mona', `${askUrl('A', paperId)}/chats`).expect(
      200,
    );
    expect((after.body as PaperChatListResponse).map((c) => c.id)).toEqual([
      two,
    ]);
  });

  it('answers 409 for a paper not indexed yet, with no chat made; 404 and 400 as ordinary JSON', async () => {
    const before = await prisma.paperChat.count({
      where: { workspacePaperId: ids['paper-unread'] },
    });
    const res = await ask('mona', 'A', ids['paper-unread']!, {
      question: QUESTION,
    }).expect(409);
    expect(res.headers['content-type']).toContain('application/json');
    expect(
      await prisma.paperChat.count({
        where: { workspacePaperId: ids['paper-unread'] },
      }),
    ).toBe(before);
    await ask('mona', 'A', randomUUID(), { question: QUESTION }).expect(404);
    await ask('mona', 'A', ids['paper-a']!, { question: 'hi' }).expect(400);
    await ask('mona', 'A', ids['paper-a']!, {
      question: QUESTION,
      chatId: 'not-a-uuid',
    }).expect(400);
  });
});
