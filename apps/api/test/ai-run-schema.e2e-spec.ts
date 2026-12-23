import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AI_PROVIDER, EMBEDDING_MODEL } from '../src/ai/ai.constants';
import { AiService } from '../src/ai/ai.service';
import { FakeAiProvider } from '../src/ai/fake.provider';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

// pgvector and the ai_run rules (task-7), checked against the real Postgres:
// needs `npm run services:init` and the migrations applied. The fake provider
// stands in for Gemini, so no test calls the real API.
describe('AI metering and pgvector (database)', () => {
  let prisma: PrismaService;
  let ai: AiService;
  let fake: FakeAiProvider;
  const run = Date.now().toString(36);
  // Undefined until created: teardown deletes only what this run made
  let userId: string | undefined;
  let workspaceId: string | undefined;

  const row = (extra: Record<string, unknown> = {}) =>
    ownerPrisma().aiRun.create({
      data: {
        feature: 'SEMANTIC_SEARCH',
        model: EMBEDDING_MODEL,
        promptVersion: 'test-v1',
        inputTokens: 10,
        outputTokens: 0,
        costMicros: 2n,
        latencyMs: 5,
        status: 'OK',
        ...extra,
      },
    });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      providers: [
        PrismaService,
        AiService,
        { provide: AI_PROVIDER, useValue: new FakeAiProvider() },
      ],
    }).compile();
    prisma = moduleRef.get(PrismaService);
    ai = moduleRef.get(AiService);
    fake = moduleRef.get<FakeAiProvider>(AI_PROVIDER);

    userId = (
      await prisma.user.create({
        data: { email: `ai-${run}@ai-run-test.example` },
      })
    ).id;
    workspaceId = (
      await prisma.workspace.create({
        data: {
          slug: `ai-test-${run}`,
          name: 'AI test club',
          kind: 'CLUB',
          joinPolicy: 'OPEN',
        },
      })
    ).id;
    // AiService writes a club's rows as a member of it (task-26)
    await ownerPrisma().membership.create({
      data: { workspaceId, userId, role: 'MEMBER' },
    });
  });

  afterAll(async () => {
    // Prisma drops an undefined filter, so an unset id would match every row:
    // each delete is guarded by its own id
    const mine = [
      ...(userId ? [{ userId }] : []),
      ...(workspaceId ? [{ workspaceId }] : []),
      { promptVersion: `gone-${run}` },
    ];
    await ownerPrisma().aiRun.deleteMany({ where: { OR: mine } });
    if (workspaceId) {
      await prisma.workspace.delete({ where: { id: workspaceId } });
    }
    if (userId) await prisma.user.delete({ where: { id: userId } });
    await ownerPrisma().$disconnect();
    await prisma.$disconnect();
  });

  it('has the vector extension switched on', async () => {
    const found = await prisma.$queryRaw<{ extname: string }[]>`
      SELECT extname FROM pg_extension WHERE extname = 'vector'`;
    expect(found).toHaveLength(1);
    const measured = await prisma.$queryRaw<{ distance: number }[]>`
      SELECT '[1,0,0]'::vector <=> '[0,1,0]'::vector AS distance`;
    expect(measured[0]?.distance).toBe(1); // cosine distance of two perpendicular vectors
  });

  it('writes one row per call through AiService, counted per workspace', async () => {
    await ai.embed(
      {
        feature: 'SEMANTIC_SEARCH',
        promptVersion: 'test-v1',
        userId,
        workspaceId,
      },
      ['a question about pgvector'],
      'query',
    );
    const rows = await ownerPrisma().aiRun.findMany({ where: { workspaceId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      userId,
      feature: 'SEMANTIC_SEARCH',
      model: `fake:${EMBEDDING_MODEL}`, // the fake provider labels its rows
      status: 'OK',
    });
  });

  it('keeps the cost, with no user and no workspace, when its user is gone before the insert', async () => {
    // A member when the call starts, deleted while the model answers
    const goneUserId = (
      await prisma.user.create({
        data: { email: `ai-gone-${run}@ai-run-test.example` },
      })
    ).id;
    await ownerPrisma().membership.create({
      data: { workspaceId: workspaceId!, userId: goneUserId, role: 'MEMBER' },
    });
    const plain = new FakeAiProvider(); // the same vectors
    jest
      .spyOn(fake, 'embed')
      .mockImplementationOnce(async (texts: string[]) => {
        await prisma.user.delete({ where: { id: goneUserId } });
        return plain.embed(texts);
      });
    await ai.embed(
      {
        feature: 'SEMANTIC_SEARCH',
        promptVersion: `gone-${run}`,
        userId: goneUserId,
        workspaceId,
      },
      ['a question asked by a user deleted mid-call'],
      'query',
    );
    const kept = await ownerPrisma().aiRun.findFirst({
      where: { promptVersion: `gone-${run}` },
    });
    // Row-level security (task-26) shows a club's rows only to a member, and
    // a deleted user is none: the row is kept for the cost, without the club
    expect(kept).toMatchObject({ userId: null, workspaceId: null });
  });

  it('refuses a club call by someone who is not a member, before the model', async () => {
    const outsider = (
      await prisma.user.create({
        data: { email: `ai-out-${run}@ai-run-test.example` },
      })
    ).id;
    const calls = jest.spyOn(fake, 'embed');
    calls.mockClear();
    try {
      await expect(
        ai.embed(
          {
            feature: 'SEMANTIC_SEARCH',
            promptVersion: `out-${run}`,
            userId: outsider,
            workspaceId,
          },
          ['a question from someone outside the club'],
          'query',
        ),
      ).rejects.toThrow('You are no longer a member of this club.');
      expect(calls).not.toHaveBeenCalled();
      expect(
        await ownerPrisma().aiRun.count({
          where: { promptVersion: `out-${run}` },
        }),
      ).toBe(0);
    } finally {
      await prisma.user.delete({ where: { id: outsider } });
    }
  });

  it('refuses a feature not in the contracts list', async () => {
    await expect(row({ feature: 'MADE_UP', workspaceId })).rejects.toThrow(
      /ai_run_feature_check/,
    );
  });

  it('refuses negative counts or cost', async () => {
    await expect(row({ inputTokens: -1, workspaceId })).rejects.toThrow(
      /ai_run_counts_check/,
    );
    await expect(row({ costMicros: -1n, workspaceId })).rejects.toThrow(
      /ai_run_counts_check/,
    );
  });

  it('keeps the cost history when the workspace or the user is deleted', async () => {
    const goneUser = await prisma.user.create({
      data: { email: `gone-${run}@ai-run-test.example` },
    });
    const goneClub = await prisma.workspace.create({
      data: {
        slug: `ai-gone-${run}`,
        name: 'Gone',
        kind: 'CLUB',
        joinPolicy: 'OPEN',
      },
    });
    const kept = await row({
      promptVersion: `gone-${run}`,
      userId: goneUser.id,
      workspaceId: goneClub.id,
    });

    await prisma.workspace.delete({ where: { id: goneClub.id } });
    await prisma.user.delete({ where: { id: goneUser.id } });

    const after = await ownerPrisma().aiRun.findFirst({
      where: { id: kept.id },
    });
    expect(after).toMatchObject({
      userId: null,
      workspaceId: null,
      costMicros: 2n,
    });
  });
});
