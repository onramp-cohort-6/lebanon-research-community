import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import request from 'supertest';
import { App } from 'supertest/types';
import type {
  AiUsageResponse,
  ApiErrorResponse,
  AskPaperResponse,
} from '@repo/contracts';
import type { Prisma, PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import {
  AI_PROVIDER,
  EMBEDDING_MODEL,
  QUESTIONS_PER_HOUR,
} from '../src/ai/ai.constants';
import { AiProviderError } from '../src/ai/ai-provider';
import { FakeAiProvider, fakeVector } from '../src/ai/fake.provider';
import { QuestionLimitService } from '../src/ai/question-limit.service';
import { SESSION_COOKIE_NAME } from '../src/auth/session.constants';
import { SessionService } from '../src/auth/session.service';
import type { WorkspaceScope } from '../src/auth/guards/workspace.guard';
import { READING_PROMPT_VERSION } from '../src/papers/reading/reading-prompts';
import { ownerPrisma } from './owner-prisma';

// The hourly AI question limit and the club's monthly usage through the real
// API, Postgres and Redis (task-28). The AI is the fake provider.
jest.setTimeout(30_000);

const TEXT = 'Cedar trees grow slowly. We measure ring widths.';
const QUESTION = 'cedar trees grow slowly ring widths';

describe('AI question limit and usage (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaClient; // the owner: fixtures and checks
  let redis: Redis;
  let questions: QuestionLimitService;
  const provider = new FakeAiProvider();
  const run = randomUUID().slice(0, 8);
  const ids: Record<string, string> = {};
  const cookies: Record<string, string> = {};

  const person = async (label: string) => {
    const user = await prisma.user.create({
      data: {
        email: `${label}-${run}@question-limit-test.example`,
        name: label,
        onboardedAt: new Date(),
      },
    });
    ids[label] = user.id;
    const session = await app.get(SessionService).createSession(user.id);
    cookies[label] = `${SESSION_COOKIE_NAME}=${session}`;
  };
  const club = async (label: string, members: string[]) => {
    const workspace = await prisma.workspace.create({
      data: {
        slug: `limit-${run}-${label.toLowerCase()}`,
        name: `Club ${label}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
        aiMonthlyLimit: 500,
      },
    });
    ids[label] = workspace.id;
    await prisma.membership.createMany({
      data: members.map((who) => ({
        workspaceId: workspace.id,
        userId: ids[who]!,
        role: 'MEMBER',
      })),
    });
    const paper = await prisma.paper.create({
      data: {
        title: `Cedar ${label}`,
        doi: `10.1000/limit-${run}-${label.toLowerCase()}`,
      },
    });
    const copy = await prisma.workspacePaper.create({
      data: {
        workspaceId: workspace.id,
        paperId: paper.id,
        indexStatus: 'INDEXED',
        indexSource: 'PDF',
        readerText: [
          {
            number: '1',
            heading: 'Introduction',
            isReferences: false,
            paragraphs: [{ id: 's1p1', text: TEXT }],
          },
        ],
      },
    });
    ids[`paper-${label}`] = copy.id;
    await prisma.$executeRaw`
      INSERT INTO paper_chunk (id, workspace_id, workspace_paper_id, position,
        section_heading, first_paragraph_id, last_paragraph_id, text,
        token_count, embedding, embedding_model)
      VALUES (uuidv7(), ${workspace.id}::uuid, ${copy.id}::uuid, 0,
        'Introduction', 's1p1', 's1p1', ${TEXT}, 10,
        ${`[${fakeVector(TEXT).join(',')}]`}::vector, ${EMBEDDING_MODEL})`;
  };

  const scopeOf = (who: string, clubLabel: string): WorkspaceScope => ({
    workspaceId: ids[clubLabel]!,
    userId: ids[who]!,
    role: 'MEMBER',
  });
  const keyOf = (who: string, clubLabel: string) =>
    `ai-questions:${ids[clubLabel]}:${ids[who]}`;
  // Straight in Redis: 20 questions over HTTP in a minute would meet the
  // per-minute AI limit first
  const useUp = async (who: string, clubLabel: string) => {
    for (let i = 0; i < QUESTIONS_PER_HOUR; i++) {
      await questions.take(scopeOf(who, clubLabel));
    }
  };
  const ask = (
    who: string,
    clubLabel: string,
    paperId = ids[`paper-${clubLabel}`]!,
  ) =>
    request(app.getHttpServer())
      .post(`/workspaces/${ids[clubLabel]}/papers/${paperId}/ask`)
      .set('Cookie', cookies[who]!)
      .send({ question: QUESTION })
      .buffer(true)
      .parse((res, done) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => (data += chunk));
        res.on('end', () => done(null, data));
      });
  /** The last event of a question's stream. */
  const lastEvent = async (who: string, clubLabel: string) => {
    const res = await ask(who, clubLabel).expect(200);
    const block = (res.body as string)
      .split('\n\n')
      .filter((b) => b.includes('event: '))
      .at(-1)!;
    return {
      event: /^event: (.*)$/m.exec(block)![1]!,
      data: JSON.parse(/^data: (.*)$/m.exec(block)![1]!) as AskPaperResponse,
    };
  };
  const get = (who: string, path: string) =>
    request(app.getHttpServer()).get(path).set('Cookie', cookies[who]!);

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AI_PROVIDER)
      .useValue(provider)
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    prisma = ownerPrisma();
    redis = app.get<Redis>('REDIS_CLIENT');
    questions = app.get(QuestionLimitService);
    for (const label of ['mona', 'mira', 'bilal']) await person(label);
    await club('A', ['mona', 'mira']);
    await club('B', ['mona']);
  });

  beforeEach(async () => {
    await redis.del(keyOf('mona', 'A'), keyOf('mona', 'B'), keyOf('mira', 'A'));
  });
  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await redis.del(keyOf('mona', 'A'), keyOf('mona', 'B'), keyOf('mira', 'A'));
    await prisma.aiRun.deleteMany({
      where: { workspaceId: { in: [ids.A!, ids.B!] } },
    });
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `limit-${run}-` } },
    });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/limit-${run}-` } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [ids.mona!, ids.mira!, ids.bilal!] } },
    });
    await app.close();
  });

  it('answers the 21st question in an hour with 429 and when to ask again, saving nothing (AC 1)', async () => {
    await useUp('mona', 'A');
    const chats = await prisma.paperChat.count({
      where: { workspaceId: ids.A },
    });
    const res = await ask('mona', 'A').expect(429);
    const body = JSON.parse(res.body as string) as ApiErrorResponse;
    expect(body.message).toBe(
      'You have asked 20 questions in this club in the last hour. You can ask again in 60 minutes.',
    );
    expect(body.retryAfterSeconds).toBeGreaterThan(3500);
    expect(Number(res.headers['retry-after'])).toBe(body.retryAfterSeconds);
    expect(
      await prisma.paperChat.count({ where: { workspaceId: ids.A } }),
    ).toBe(chats);
  });

  it('counts each member and each club on its own', async () => {
    await useUp('mona', 'A');
    expect((await lastEvent('mira', 'A')).data.remainingQuestions).toBe(19);
    expect((await lastEvent('mona', 'B')).data.remainingQuestions).toBe(19);
  });

  it('returns the questions left with each answer (AC 6)', async () => {
    expect((await lastEvent('mona', 'A')).data.remainingQuestions).toBe(19);
    expect((await lastEvent('mona', 'A')).data.remainingQuestions).toBe(18);
  });

  it('counts the questions left when the answer finishes, not when it was asked (AC 6)', async () => {
    jest.spyOn(provider, 'embed').mockImplementationOnce(async (texts) => {
      // Another question in a second chat, while this one is being answered
      await questions.take(scopeOf('mona', 'A'));
      return new FakeAiProvider().embed(texts);
    });
    expect((await lastEvent('mona', 'A')).data.remainingQuestions).toBe(18);
  });

  it('still finishes the answer when the questions left cannot be counted', async () => {
    const place = await questions.take(scopeOf('mona', 'A'));
    jest.spyOn(redis, 'eval').mockRejectedValueOnce(new Error('redis down'));
    await expect(questions.left(scopeOf('mona', 'A'), place)).resolves.toBe(19);
  });

  it('does not count a failed AI call, or a question refused before it (AC 2)', async () => {
    jest
      .spyOn(provider, 'embed')
      .mockRejectedValueOnce(new AiProviderError('ERROR', 'provider down'));
    expect((await lastEvent('mona', 'A')).event).toBe('error');
    await ask('mona', 'A', randomUUID()).expect(404);
    expect(await redis.zcard(keyOf('mona', 'A'))).toBe(0);
    expect((await lastEvent('mona', 'A')).data.remainingQuestions).toBe(19);
  });

  it('opens a cached summary at the limit (AC 3)', async () => {
    await prisma.paperSummary.create({
      data: {
        workspaceId: ids.A!,
        workspacePaperId: ids['paper-A']!,
        mode: 'SUMMARY',
        promptVersion: READING_PROMPT_VERSION.SUMMARY,
        model: 'fake',
        status: 'READY',
        blocks: [
          { heading: 'Problem', points: [{ text: 'Cached.', citations: [] }] },
        ],
      },
    });
    await useUp('mona', 'A');
    const res = await get(
      'mona',
      `/workspaces/${ids.A}/papers/${ids['paper-A']}/ai/SUMMARY`,
    ).expect(200);
    expect(res.text).toContain('Cached.');
  });

  it('gives the last place to one of several questions sent at once', async () => {
    const results = await Promise.allSettled(
      Array.from({ length: QUESTIONS_PER_HOUR + 5 }, () =>
        questions.take(scopeOf('mona', 'A')),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(
      QUESTIONS_PER_HOUR,
    );
  });

  it('frees a place an hour after its question, and says how long that is', async () => {
    await useUp('mona', 'A');
    const key = keyOf('mona', 'A');
    const [oldest, second] = await redis.zrange(key, 0, 1);
    // The oldest was asked 50 minutes ago: ten to wait
    await redis.zadd(key, Date.now() - 50 * 60_000, oldest!);
    await expect(questions.take(scopeOf('mona', 'A'))).rejects.toThrow(
      /ask again in (10|11) minutes\.$/,
    );
    // Now over an hour ago: one place, and only one
    await redis.zadd(key, Date.now() - 61 * 60_000, oldest!);
    await redis.zadd(key, Date.now() - 59 * 60_000, second!);
    await expect(questions.take(scopeOf('mona', 'A'))).resolves.toMatchObject({
      remaining: 0,
    });
    await expect(questions.take(scopeOf('mona', 'A'))).rejects.toThrow();
  });

  it("shows any member the club's successful calls this month against its quota (AC 5)", async () => {
    await prisma.aiRun.deleteMany({
      where: { workspaceId: { in: [ids.A!, ids.B!] } },
    });
    const now = new Date();
    const lastMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1,
    );
    const row = (
      over: Partial<Prisma.AiRunCreateManyInput>,
    ): Prisma.AiRunCreateManyInput => ({
      workspaceId: ids.A!,
      userId: ids.mona!,
      feature: 'PAPER_QUESTION',
      model: 'fake',
      promptVersion: 'v1',
      inputTokens: 1,
      outputTokens: 1,
      costMicros: 0n,
      latencyMs: 1,
      status: 'OK',
      ...over,
    });
    await prisma.aiRun.createMany({
      data: [
        row({ feature: 'PAPER_SUMMARY' }),
        row({}),
        row({ userId: ids.mira! }),
        row({ status: 'ERROR' }),
        row({ createdAt: lastMonth }),
        row({ workspaceId: ids.B! }),
      ],
    });
    const path = `/workspaces/${ids.A}/ai/usage`;
    const usage = (await get('mira', path).expect(200)).body as AiUsageResponse;
    expect(usage).toMatchObject({
      used: 3,
      limit: 500,
      byFeature: [
        { feature: 'PAPER_QUESTION', count: 2 },
        { feature: 'PAPER_SUMMARY', count: 1 },
      ],
    });
    expect(new Date(usage.periodStart).getUTCDate()).toBe(1);
    expect(new Date(usage.periodEnd).getTime()).toBeGreaterThan(Date.now());
    await get('bilal', path).expect(404);
  });
});
