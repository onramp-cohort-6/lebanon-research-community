import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../src/database/prisma.service';
import { ownerPrisma } from './owner-prisma';

// forWorkspace against the real Postgres (task-4): the filter holds inside the
// interactive transaction, and app.workspace_id lives only as long as it.
// Needs `npm run services:init` and the migrations applied.
describe('forWorkspace (database)', () => {
  let prisma: PrismaService;
  // Random, so another suite starting in the same millisecond cannot clash
  const run = randomUUID().slice(0, 8);
  let alice: string;
  let bob: string;
  let clubA: string;
  let clubB: string;

  const club = async (n: number) =>
    (
      await prisma.workspace.create({
        data: {
          slug: `test-${run}-${n}`,
          name: `Scope test ${n}`,
          kind: 'CLUB',
          joinPolicy: 'OPEN',
        },
      })
    ).id;
  const user = async (label: string) =>
    (
      await prisma.user.create({
        data: { email: `${label}-${run}@scope-test.example` },
      })
    ).id;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule.forRoot()],
      providers: [PrismaService],
    }).compile();
    prisma = moduleRef.get(PrismaService);

    alice = await user('alice');
    bob = await user('bob');
    clubA = await club(1);
    clubB = await club(2);
    await ownerPrisma().membership.createMany({
      data: [
        { workspaceId: clubA, userId: alice, role: 'ADMIN' },
        { workspaceId: clubB, userId: alice },
        { workspaceId: clubB, userId: bob },
      ],
    });
  });

  afterAll(async () => {
    await prisma.workspace.deleteMany({
      where: { slug: { startsWith: `test-${run}-` } },
    });
    await prisma.user.deleteMany({ where: { id: { in: [alice, bob] } } });
    await ownerPrisma().$disconnect();
    await prisma.$disconnect();
  });

  it('reads only the scoped workspace', async () => {
    const rows = await prisma.forWorkspace(clubA, alice, (tx) =>
      tx.membership.findMany({ select: { workspaceId: true } }),
    );
    expect(rows).toEqual([{ workspaceId: clubA }]);
  });

  it('does not find another workspace by its unique key', async () => {
    const row = await prisma.forWorkspace(clubA, alice, (tx) =>
      tx.membership.findUnique({
        where: { workspaceId_userId: { workspaceId: clubB, userId: bob } },
      }),
    );
    expect(row).toBeNull();
    const workspace = await prisma.forWorkspace(clubA, alice, (tx) =>
      tx.workspace.findFirst({ where: { id: clubB } }),
    );
    expect(workspace).toBeNull();
  });

  it('cannot change another workspace', async () => {
    const result = await prisma.forWorkspace(clubA, alice, (tx) =>
      tx.membership.updateMany({
        where: { userId: bob },
        data: { role: 'ADMIN' },
      }),
    );
    expect(result.count).toBe(0);
    const bobInB = await ownerPrisma().membership.findUniqueOrThrow({
      where: { workspaceId_userId: { workspaceId: clubB, userId: bob } },
    });
    expect(bobInB.role).toBe('MEMBER');
  });

  it('creates a row that sets relations with connect, in the scoped workspace', async () => {
    const row = await prisma.forWorkspace(clubA, alice, (tx) =>
      tx.membership.create({
        data: {
          user: { connect: { id: bob } },
          workspace: { connect: { id: clubA } },
          role: 'MEMBER',
        },
        select: { workspaceId: true, userId: true },
      }),
    );
    expect(row).toEqual({ workspaceId: clubA, userId: bob });
    await ownerPrisma().membership.delete({
      where: { workspaceId_userId: { workspaceId: clubA, userId: bob } },
    });
  });

  it('refuses a nested write through a public model, so no other workspace changes', async () => {
    await expect(
      prisma.forWorkspace(clubA, alice, (tx) =>
        tx.user.update({
          where: { id: alice },
          data: { memberships: { deleteMany: {} } },
        }),
      ),
    ).rejects.toThrow(/is not scoped/);
    const kept = await ownerPrisma().membership.count({
      where: { userId: alice },
    });
    expect(kept).toBe(2);
  });

  it('refuses a connect from the workspace side, so no membership moves between workspaces', async () => {
    await expect(
      prisma.forWorkspace(clubA, alice, (tx) =>
        tx.workspace.update({
          where: { id: clubA },
          data: {
            memberships: {
              connect: {
                workspaceId_userId: { workspaceId: clubB, userId: bob },
              },
            },
          },
        }),
      ),
    ).rejects.toThrow(/is not scoped/);
    const bobInB = await ownerPrisma().membership.findUnique({
      where: { workspaceId_userId: { workspaceId: clubB, userId: bob } },
    });
    expect(bobInB).not.toBeNull();
  });

  it('refuses a read of tenant rows through a public model', async () => {
    await expect(
      prisma.forWorkspace(clubA, alice, (tx) =>
        tx.user.findUnique({
          where: { id: alice },
          include: { memberships: true },
        }),
      ),
    ).rejects.toThrow(/rows of every workspace/);
  });

  it('sets app.workspace_id and app.user_id for the transaction only', async () => {
    const inside = await prisma.forWorkspace(
      clubA,
      alice,
      (tx) =>
        tx.$queryRaw<{ workspace: string; user: string }[]>`
        SELECT current_setting('app.workspace_id', true) AS workspace,
               current_setting('app.user_id', true) AS "user"`,
    );
    expect(inside).toEqual([{ workspace: clubA, user: alice }]);

    const after = await prisma.$queryRaw<{ workspace: string | null }[]>`
      SELECT nullif(current_setting('app.workspace_id', true), '') AS workspace`;
    expect(after).toEqual([{ workspace: null }]);
  });

  it('rolls back when the work fails', async () => {
    await expect(
      prisma.forWorkspace(clubA, alice, async (tx) => {
        await tx.workspace.update({
          where: { id: clubA },
          data: { name: 'Renamed' },
        });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    const a = await prisma.workspace.findUniqueOrThrow({
      where: { id: clubA },
    });
    expect(a.name).toBe('Scope test 1');
  });
});
