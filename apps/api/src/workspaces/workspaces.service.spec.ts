import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import type { ResearchersService } from '../researchers/researchers.service';
import { WorkspacesService } from './workspaces.service';

describe('WorkspacesService', () => {
  const scope = {
    workspaceId: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: '01890a5d-ac96-774b-bcce-b302099a8058',
    role: 'MODERATOR' as const,
  };
  const findFirst = jest.fn();
  const findMany = jest.fn();
  const findRequests = jest.fn();
  const forWorkspace = jest.fn(
    (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
      work({
        workspace: { findFirst },
        membership: { findMany },
        joinRequest: { findMany: findRequests },
      }),
  );
  const verifiedAchievementCounts = jest.fn();
  const mutualCounts = jest.fn();
  const service = new WorkspacesService(
    { forWorkspace } as unknown as PrismaService,
    {
      verifiedAchievementCounts,
      mutualCounts,
    } as unknown as ResearchersService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    findMany.mockResolvedValue([]);
    findRequests.mockResolvedValue([]);
    verifiedAchievementCounts.mockResolvedValue(new Map());
    mutualCounts.mockResolvedValue(new Map());
  });

  it('reads inside the caller scope and adds their role', async () => {
    findFirst.mockResolvedValue({
      id: scope.workspaceId,
      slug: 'readers',
      name: 'Readers',
      kind: 'CLUB',
    });

    await expect(service.summary(scope)).resolves.toEqual({
      id: scope.workspaceId,
      slug: 'readers',
      name: 'Readers',
      kind: 'CLUB',
      role: 'MODERATOR',
    });
    expect(forWorkspace).toHaveBeenCalledWith(
      scope.workspaceId,
      scope.userId,
      expect.any(Function),
    );
  });

  it('answers 404 if the workspace went between the guard and the read', async () => {
    findFirst.mockResolvedValue(null);

    await expect(service.summary(scope)).rejects.toThrow(NotFoundException);
  });

  it('gives a member with no profile an empty headline', async () => {
    findMany.mockResolvedValue([
      {
        role: 'MEMBER',
        joinedAt: new Date('2026-12-01T10:00:00Z'),
        user: { id: 'u1', name: 'Rana', profile: null },
      },
    ]);

    await expect(service.members(scope)).resolves.toEqual({
      members: [
        {
          user: { id: 'u1', name: 'Rana', headline: '' },
          role: 'MEMBER',
          joinedAt: '2026-12-01T10:00:00.000Z',
        },
      ],
      joinRequests: [],
    });
  });

  it('gives a moderator no join requests and does not read them', async () => {
    await expect(service.members(scope)).resolves.toMatchObject({
      joinRequests: [],
    });
    expect(findRequests).not.toHaveBeenCalled();
  });

  it('gives an admin the waiting requests with their counts', async () => {
    findRequests.mockResolvedValue([
      {
        id: 'r1',
        message: 'I read your papers',
        createdAt: new Date('2026-12-02T10:00:00Z'),
        user: { id: 'u2', name: 'Omar', profile: { headline: 'Chemist' } },
      },
      {
        id: 'r2',
        message: null,
        createdAt: new Date('2026-12-03T10:00:00Z'),
        user: { id: 'u3', name: 'Lina', profile: null },
      },
    ]);
    verifiedAchievementCounts.mockResolvedValue(new Map([['u2', 3]]));
    mutualCounts.mockResolvedValue(new Map([['u3', 2]]));

    const admin = { ...scope, role: 'ADMIN' as const };
    const { joinRequests } = await service.members(admin);

    expect(joinRequests).toEqual([
      {
        id: 'r1',
        user: { id: 'u2', name: 'Omar', headline: 'Chemist' },
        message: 'I read your papers',
        verifiedAchievementCount: 3,
        mutualConnectionCount: 0,
        createdAt: '2026-12-02T10:00:00.000Z',
      },
      {
        id: 'r2',
        user: { id: 'u3', name: 'Lina', headline: '' },
        message: null,
        verifiedAchievementCount: 0,
        mutualConnectionCount: 2,
        createdAt: '2026-12-03T10:00:00.000Z',
      },
    ]);
    expect(mutualCounts).toHaveBeenCalledWith(admin.userId, ['u2', 'u3']);
    expect(verifiedAchievementCounts).toHaveBeenCalledWith(['u2', 'u3']);
  });
});
