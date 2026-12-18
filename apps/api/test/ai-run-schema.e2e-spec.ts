import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';

// pgvector and the ai_run rules (task-7), checked against the real Postgres:
// needs `npm run services:init` and the migrations applied.
describe('AI metering and pgvector (database)', () => {
  let prisma: PrismaService;
  const run = Date.now().toString(36);
  // Undefined until created: teardown deletes only what this run made
  let userId: string | undefined;
  let workspaceId: string | undefined;

  const row = (extra: Record<string, unknown> = {}) =>
    prisma.aiRun.create({
      data: {
        feature: 'SEMANTIC_SEARCH',
        model: 'gemini-embedding-001',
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
      providers: [PrismaService],
    }).compile();
    prisma = moduleRef.get(PrismaService);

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
  });

  afterAll(async () => {
    // Prisma drops an undefined filter, so an unset id would match every row:
    // each delete is guarded by its own id
    const mine = [
      ...(userId ? [{ userId }] : []),
      ...(workspaceId ? [{ workspaceId }] : []),
      { promptVersion: `gone-${run}` },
    ];
    await prisma.aiRun.deleteMany({ where: { OR: mine } });
    if (workspaceId) {
      await prisma.workspace.delete({ where: { id: workspaceId } });
    }
    if (userId) await prisma.user.delete({ where: { id: userId } });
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

  it('stores a row counted against its workspace', async () => {
    await row({ userId, workspaceId });
    const rows = await prisma.aiRun.findMany({ where: { workspaceId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId, status: 'OK', costMicros: 2n });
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

    const after = await prisma.aiRun.findFirst({ where: { id: kept.id } });
    expect(after).toMatchObject({
      userId: null,
      workspaceId: null,
      costMicros: 2n,
    });
  });
});
