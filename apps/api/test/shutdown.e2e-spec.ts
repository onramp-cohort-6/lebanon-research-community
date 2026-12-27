import { randomUUID } from 'node:crypto';
import { getQueueToken, getSharedConfigToken } from '@nestjs/bullmq';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import Redis from 'ioredis';
import type { PrismaClient } from '@repo/db';
import { AiService } from '../src/ai/ai.service';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { PrismaService } from '../src/database/prisma.service';
import type { WorkspaceTx } from '../src/database/workspace-scope';
import { PAPER_INDEX_QUEUE, PAPER_JOBS } from '../src/papers/papers.constants';
import { ownerPrisma } from './owner-prisma';

type SaveWork = (tx: WorkspaceTx) => Promise<unknown>;

// A deploy stops the API while jobs run (task-96). The running ones must
// finish: a job cut off after its model call is retried and pays for it again.
describe('Shutdown (e2e)', () => {
  const run = randomUUID().slice(0, 8);
  // Its own queues: another suite's worker must not take this job
  const prefix = `shutdown-${run}`;
  let app: INestApplication;
  let prisma: PrismaClient;
  let userId: string | undefined;
  let workspaceId: string | undefined;
  let paperId: string | undefined;
  let closed: Promise<void> | undefined;

  beforeAll(async () => {
    prisma = ownerPrisma();
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getSharedConfigToken())
      .useValue({ connection: { url: process.env.REDIS_URL }, prefix })
      .compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await (closed ?? app.close());
    if (workspaceId) {
      await prisma.workspace.delete({ where: { id: workspaceId } });
    }
    if (paperId) await prisma.paper.delete({ where: { id: paperId } });
    if (userId) {
      await prisma.aiRun.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } });
    }
    await prisma.$disconnect();
    const redis = new Redis(process.env.REDIS_URL);
    const keys = await redis.keys(`${prefix}:*`);
    if (keys.length) await redis.del(keys);
    await redis.quit();
  }, 30_000);

  it('finishes the running job before it closes the database', async () => {
    const user = await prisma.user.create({
      data: {
        email: `nada-${run}@shutdown-test.example`,
        name: 'nada',
        onboardedAt: new Date(),
      },
    });
    userId = user.id;
    const workspace = await prisma.workspace.create({
      data: {
        slug: prefix,
        name: `Shutdown ${run}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    workspaceId = workspace.id;
    await prisma.membership.create({
      data: { workspaceId, userId, role: 'ADMIN' },
    });
    const paper = await prisma.paper.create({
      data: {
        doi: `10.5555/${prefix}`,
        title: 'Shutdown paper',
        abstract: 'An abstract to index.',
        lookupStatus: 'FOUND',
      },
    });
    paperId = paper.id;
    const runId = randomUUID();
    const copy = await prisma.workspacePaper.create({
      data: { workspaceId, paperId, addedById: userId, indexRunId: runId },
    });

    // Holds the save that follows the paid model call, so the app closes
    // while its transaction is open
    const ai: AiService = app.get(AiService);
    const realEmbed = ai.embed.bind(ai) as typeof ai.embed;
    let paid = false; // the quota check and the ai_run row come before it
    const embed = jest
      .spyOn(ai, 'embed')
      .mockImplementation(async (...args) => {
        const vectors = await realEmbed(...args);
        paid = true;
        return vectors;
      });
    const db: PrismaService = app.get(PrismaService);
    const forWorkspace = db.forWorkspace.bind(db) as typeof db.forWorkspace;
    let saving: () => void;
    const saveOpen = new Promise<void>((resolve) => (saving = resolve));
    const held = (id: string, user: string, work: SaveWork) =>
      forWorkspace(id, user, async (tx) => {
        if (paid) {
          saving();
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
        return work(tx);
      });
    jest.spyOn(db, 'forWorkspace').mockImplementation(held);

    const queue = app.get<Queue>(getQueueToken(PAPER_INDEX_QUEUE));
    await queue.add(PAPER_JOBS.INDEX, {
      workspaceId,
      workspacePaperId: copy.id,
      userId,
      runId,
    });
    await saveOpen;
    closed = app.close();
    await closed;

    expect(
      await prisma.workspacePaper.findUniqueOrThrow({
        where: { id: copy.id },
        select: { indexStatus: true, indexedChunks: true },
      }),
    ).toEqual({ indexStatus: 'INDEXED', indexedChunks: 1 });
    expect(embed).toHaveBeenCalledTimes(1);
    expect(await prisma.aiRun.count({ where: { workspaceId } })).toBe(1);
  }, 20_000);
});
