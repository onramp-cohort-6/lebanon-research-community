import { randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import type { PaperSummaryResponse, ReadingPointEvent } from '@repo/contracts';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { AI_PROVIDER } from '../src/ai/ai.constants';
import type { ChatEvent, ChatRequest } from '../src/ai/ai-provider';
import { FAKE_CUT_SHORT_MARKER, FakeAiProvider } from '../src/ai/fake.provider';
import { READING_PROMPT_VERSION } from '../src/papers/reading/reading-prompts';
import { SessionService } from '../src/auth/session.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { ownerPrisma } from './owner-prisma';

// The four reading modes through the real API and Postgres (task-22). The AI
// is the fake provider, whatever GEMINI_API_KEY says: it answers with valid points, one
// junk line and one point citing a passage that is not in the paper, and
// remembers each request it received.
jest.setTimeout(30_000);

// The fake provider's answers are cached under its own model name
const CHAT_MODEL = 'fake';

interface SseEvent {
  event: string;
  data: unknown;
}

const parseSse = (text: string): SseEvent[] =>
  text
    .split('\n\n')
    .filter(Boolean)
    .map((block) => {
      const event = /^event: (.*)$/m.exec(block)![1]!;
      return {
        event,
        data: JSON.parse(/^data: (.*)$/m.exec(block)![1]!) as unknown,
      };
    });

describe('AI reading modes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};
  const TITLE = `Cedar Growth ${run}`;
  const OTHER_CLUB_MARKER = `SECRET-OTHER-CLUB-${run}`;

  const sections = (marker: string) => [
    {
      number: '1',
      heading: 'Introduction',
      isReferences: false,
      paragraphs: [
        { id: 's1p1', text: `Cedars grow slowly. ${marker}` },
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
        email: `${label}-${run}@reading-test.example`,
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
        slug: `read-${run}-${label.toLowerCase()}`,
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
  // A catalog paper copied into a club, with its text read (or not)
  const paperIn = async (
    clubLabel: string,
    key: string,
    options: { indexed?: boolean; marker?: string } = {},
  ) => {
    const p = await prisma.paper.create({
      data: { title: TITLE, doi: `10.1000/run-${run}-${key}` },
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
              readerText: sections(options.marker ?? 'plain'),
            }),
      },
    });
    ids[`paper-${key}`] = wp.id;
    return wp.id;
  };
  const path = (clubLabel: string, paperId: string, mode: string) =>
    `/workspaces/${ids[clubLabel]}/papers/${paperId}/ai/${mode}`;
  const open = (who: string, url: string) =>
    request(app.getHttpServer())
      .get(url)
      .set('Cookie', cookies[who]!)
      .set('Accept', 'text/event-stream') // as EventSource asks
      .buffer(true)
      .parse((res, done) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => done(null, data));
      });
  const stream = async (who: string, url: string) => {
    const res = await open(who, url).expect(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(res.headers['x-accel-buffering']).toBe('no');
    return parseSse(res.body as string);
  };
  const rowOf = (paperId: string, mode: string) =>
    prisma.paperSummary.findFirst({
      where: { workspacePaperId: paperId, mode, model: CHAT_MODEL },
    });
  const readingCalls = () =>
    FakeAiProvider.chatRequests.filter((r) => r.system.includes('<paper>'));

  const fake = new FakeAiProvider();

  beforeAll(async () => {
    // Never Gemini, even with a key in the environment: no test calls a model
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AI_PROVIDER)
      .useValue(fake)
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
    // The same title in another club, with a text only that club may see
    await paperIn('B', 'b', { marker: OTHER_CLUB_MARKER });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `read-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/run-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.mona!, ids.mira!, ids.bilal!] } },
    });
    await app.close();
  });

  it('streams a Summary as points, then done, and saves it (AC 1, 5)', async () => {
    const before = readingCalls().length;
    const events = await stream('mona', path('A', ids['paper-a']!, 'SUMMARY'));

    expect(events.at(-1)!.event).toBe('done');
    const points = events.slice(0, -1);
    expect(points.length).toBeGreaterThan(0);
    for (const e of points) {
      expect(e.event).toBe('point');
      const { heading, point } = e.data as ReadingPointEvent;
      expect(['Problem', 'Method', 'Key results', 'Why it matters']).toContain(
        heading,
      );
      // Every point cites a passage that exists in this paper
      expect(point.citations.length).toBeGreaterThan(0);
      for (const c of point.citations) {
        expect(['s1p1', 's1p2', 's2p1']).toContain(c.paragraphId);
        expect(['1', '2']).toContain(c.sectionNumber);
      }
    }
    const done = events.at(-1)!.data as PaperSummaryResponse;
    expect(done.cached).toBe(false);
    expect(done.mode).toBe('SUMMARY');
    expect(JSON.stringify(done)).not.toContain('s99p99');
    expect(JSON.stringify(done)).not.toContain('not in the paper');
    expect(done.blocks.map((b) => b.heading)).toEqual([
      'Problem',
      'Method',
      'Key results',
      'Why it matters',
    ]);
    expect(readingCalls().length - before).toBe(1);
    expect((await rowOf(ids['paper-a']!, 'SUMMARY'))?.status).toBe('READY');
  });

  it('serves the second open from the cache: one done, no model call (AC 2)', async () => {
    // Its own paper, so it does not depend on the test before it
    const paperId = await paperIn('A', 'cache');
    await stream('mona', path('A', paperId, 'SUMMARY'));
    const before = readingCalls().length;
    const events = await stream('mira', path('A', paperId, 'SUMMARY'));
    expect(events.map((e) => e.event)).toEqual(['done']);
    expect((events[0]!.data as PaperSummaryResponse).cached).toBe(true);
    expect(readingCalls().length).toBe(before);
  });

  it("puts only this club's paper in the prompt (AC 3)", async () => {
    // The first open of a mode in club B, same title as A's paper
    const before = readingCalls().length;
    await stream('bilal', path('B', ids['paper-b']!, 'GAPS'));
    const bPrompt = readingCalls()[before]!.messages[0]!.text;
    expect(bPrompt).toContain(OTHER_CLUB_MARKER);

    const beforeA = readingCalls().length;
    await stream('mona', path('A', ids['paper-a']!, 'GAPS'));
    const aCalls = readingCalls().slice(beforeA);
    expect(aCalls).toHaveLength(1);
    expect(aCalls[0]!.messages[0]!.text).toContain(
      'We count rings on 40 trees.',
    );
    expect(aCalls[0]!.messages[0]!.text).not.toContain(OTHER_CLUB_MARKER);
    expect(aCalls[0]!.system).not.toContain(OTHER_CLUB_MARKER);
  });

  it('ten members opening a new mode at once cause one model call (AC 6)', async () => {
    const before = readingCalls().length;
    const all = await Promise.all(
      Array.from({ length: 10 }, () =>
        stream('mira', path('A', ids['paper-a']!, 'PLAIN_ENGLISH')),
      ),
    );
    expect(readingCalls().length - before).toBe(1);
    const results = all.map(
      (events) => events.at(-1)!.data as PaperSummaryResponse,
    );
    expect(results.every((r) => r.mode === 'PLAIN_ENGLISH')).toBe(true);
    for (const r of results) expect(r.blocks).toEqual(results[0]!.blocks);
    // One request generated, nine waited for it
    expect(all.filter((events) => events.length > 1)).toHaveLength(1);
    expect(results.filter((r) => r.cached)).toHaveLength(9);
    const rows = await prisma.paperSummary.count({
      where: { workspacePaperId: ids['paper-a']!, mode: 'PLAIN_ENGLISH' },
    });
    expect(rows).toBe(1);
  });

  it('answers 404 to a non-member, 404 to an unknown paper, 409 to an unread paper, 400 to a bad mode', async () => {
    const asJson = (who: string, url: string) =>
      request(app.getHttpServer()).get(url).set('Cookie', cookies[who]!);
    await asJson('bilal', path('A', ids['paper-a']!, 'SUMMARY')).expect(404);
    await asJson('mona', path('A', randomUUID(), 'SUMMARY')).expect(404);
    // Club A's paper id under club B's route is not found either
    await asJson('bilal', path('B', ids['paper-a']!, 'SUMMARY')).expect(404);
    const unread = await asJson(
      'mona',
      path('A', ids['paper-unread']!, 'SUMMARY'),
    ).expect(409);
    expect((unread.body as { message: string }).message).toBe(
      'This paper is still being read. Try again in a minute.',
    );
    expect(unread.headers['content-type']).toContain('application/json');
    await asJson('mona', path('A', ids['paper-a']!, 'POETRY')).expect(400);
    await asJson('mona', path('A', 'not-a-uuid', 'SUMMARY')).expect(400);
    expect(await rowOf(ids['paper-unread']!, 'SUMMARY')).toBeNull();
  });

  it('never saves a cut-short answer as READY, and the next open generates it', async () => {
    const paperId = await paperIn('A', 'cut', {
      marker: FAKE_CUT_SHORT_MARKER,
    });
    const events = await stream('mona', path('A', paperId, 'SUMMARY'));
    expect(events.at(-1)!.event).toBe('error');
    expect(events.map((e) => e.event)).not.toContain('done');
    expect((events.at(-1)!.data as { message: string }).message).toBe(
      'The answer stopped before the end. Try again.',
    );
    const row = await rowOf(paperId, 'SUMMARY');
    expect(row?.status).toBe('FAILED');
    expect(row?.blocks).toBeNull();
    const runs = await prisma.aiRun.findMany({
      where: {
        workspaceId: ids.A!,
        feature: 'PAPER_SUMMARY',
        userId: ids.mona!,
      },
      orderBy: { createdAt: 'desc' },
      take: 1,
    });
    expect(runs[0]?.status).toBe('ERROR');
    expect(runs[0]?.outputTokens).toBeGreaterThan(0);

    // The text no longer holds the marker: the next open generates and saves
    await prisma.workspacePaper.update({
      where: { id: paperId },
      data: { readerText: sections('plain') },
    });
    const retried = await stream('mira', path('A', paperId, 'SUMMARY'));
    expect(retried.at(-1)!.event).toBe('done');
    expect((await rowOf(paperId, 'SUMMARY'))?.status).toBe('READY');
  });

  it('retries a FAILED row on the next open', async () => {
    await prisma.paperSummary.create({
      data: {
        workspaceId: ids.A!,
        workspacePaperId: ids['paper-a']!,
        mode: 'TECHNICAL',
        promptVersion: READING_PROMPT_VERSION.TECHNICAL,
        model: CHAT_MODEL,
        status: 'FAILED',
        failureReason: 'The model was down.',
      },
    });
    const before = readingCalls().length;
    const events = await stream(
      'mona',
      path('A', ids['paper-a']!, 'TECHNICAL'),
    );
    expect(events.at(-1)!.event).toBe('done');
    expect(readingCalls().length - before).toBe(1);
    const row = await rowOf(ids['paper-a']!, 'TECHNICAL');
    expect(row?.status).toBe('READY');
    expect(row?.failureReason).toBeNull();
  });

  it('takes over a GENERATING row whose run crashed', async () => {
    const paperId = await paperIn('A', 'stale');
    const stale = await prisma.paperSummary.create({
      data: {
        workspaceId: ids.A!,
        workspacePaperId: paperId,
        mode: 'SUMMARY',
        promptVersion: READING_PROMPT_VERSION.SUMMARY,
        model: CHAT_MODEL,
        status: 'GENERATING',
      },
    });
    await prisma.$executeRaw`UPDATE paper_summary SET updated_at = now() - interval '5 minutes' WHERE id = ${stale.id}::uuid`;
    const before = readingCalls().length;
    const events = await stream('mona', path('A', paperId, 'SUMMARY'));
    expect(events.at(-1)!.event).toBe('done');
    expect(events.length).toBeGreaterThan(1); // this request generated
    expect(readingCalls().length - before).toBe(1);
    const rows = await prisma.paperSummary.findMany({
      where: { workspacePaperId: paperId, mode: 'SUMMARY' },
    });
    expect(rows).toHaveLength(1); // the same row, taken over
    expect(rows[0]!.status).toBe('READY');
    // under a new id: the crashed run, if it wakes up, can write nothing
    expect(rows[0]!.id).not.toBe(stale.id);
    const late = await prisma.paperSummary.updateMany({
      where: { id: stale.id, status: 'GENERATING' },
      data: { status: 'FAILED' },
    });
    expect(late.count).toBe(0);
  });

  it('never generates for a request that is not the reader stream', async () => {
    // A link followed from another site, or the browser asking why a stream
    // failed: it asks for HTML or JSON, never text/event-stream
    const paperId = await paperIn('A', 'peek');
    const before = readingCalls().length;
    for (const accept of ['text/html', 'application/json', undefined]) {
      const req = request(app.getHttpServer())
        .get(path('A', paperId, 'SUMMARY'))
        .set('Cookie', cookies.mona!);
      const res = await (accept ? req.set('Accept', accept) : req).expect(503);
      expect((res.body as { message: string }).message).toBe(
        'The answer could not be generated this time. Try again in a moment.',
      );
    }
    expect(readingCalls().length).toBe(before);
    expect(await rowOf(paperId, 'SUMMARY')).toBeNull();

    // A failed run's reason is what such a request reads
    await prisma.paperSummary.create({
      data: {
        workspaceId: ids.A!,
        workspacePaperId: paperId,
        mode: 'GAPS',
        promptVersion: READING_PROMPT_VERSION.GAPS,
        model: CHAT_MODEL,
        status: 'FAILED',
        failureReason: 'This workspace used its AI calls.',
      },
    });
    const failed = await request(app.getHttpServer())
      .get(path('A', paperId, 'GAPS'))
      .set('Cookie', cookies.mona!)
      .set('Accept', 'application/json')
      .expect(503);
    expect((failed.body as { message: string }).message).toBe(
      'This workspace used its AI calls.',
    );
    expect(readingCalls().length).toBe(before);

    // Once the reader made the answer, any request reads it from the cache
    await stream('mona', path('A', paperId, 'SUMMARY'));
    const cached = await request(app.getHttpServer())
      .get(path('A', paperId, 'SUMMARY'))
      .set('Cookie', cookies.mira!)
      .set('Accept', 'application/json')
      .expect(200);
    expect(parseSse(cached.text).map((e) => e.event)).toEqual(['done']);
  });

  it('still saves the answer when the browser closes the stream early', async () => {
    const server = app.getHttpServer() as http.Server;
    if (!server.listening) {
      await new Promise<void>((resolve) => server.listen(0, resolve));
    }
    const { port } = server.address() as AddressInfo;
    const mode = 'GAPS';
    // GAPS of paper A was made by the AC 3 test: use a fresh paper
    const paperId = await paperIn('A', 'early');
    // The model stops after its first complete point until the browser has
    // gone, so the close lands in the middle of the generation
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const plain = new FakeAiProvider(); // the same answers, unpaused
    jest.spyOn(fake, 'streamChat').mockImplementationOnce(async function* (
      request: ChatRequest,
    ): AsyncGenerator<ChatEvent> {
      let paused = false;
      for await (const event of plain.streamChat(request)) {
        yield event;
        if (!paused && event.type === 'text' && event.text.includes('\n')) {
          paused = true;
          await gate;
        }
      }
    });
    await new Promise<void>((resolve, reject) => {
      const req = http.get(
        {
          port,
          path: path('A', paperId, mode),
          headers: { Cookie: cookies.mona!, Accept: 'text/event-stream' },
        },
        (res) => {
          res.setEncoding('utf8');
          res.once('data', () => {
            req.destroy(); // the browser goes away after the first piece
            resolve();
          });
        },
      );
      req.on('error', () => undefined); // the destroy
      setTimeout(() => reject(new Error('no first piece')), 10_000);
    });
    // Gone while the answer is still being written
    expect((await rowOf(paperId, mode))?.status).toBe('GENERATING');
    release();
    let status = '';
    for (let i = 0; i < 100 && status !== 'READY'; i++) {
      status = (await rowOf(paperId, mode))?.status ?? '';
      if (status !== 'READY') await new Promise((r) => setTimeout(r, 100));
    }
    expect(status).toBe('READY');
    // The next member gets it from the cache
    const events = await stream('mira', path('A', paperId, mode));
    expect(events.map((e) => e.event)).toEqual(['done']);
  });
});
