import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import { WorkspacesService } from './workspaces.service';

describe('WorkspacesService', () => {
  const scope = {
    workspaceId: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: '01890a5d-ac96-774b-bcce-b302099a8058',
    role: 'MODERATOR' as const,
  };
  const findFirst = jest.fn();
  const findMany = jest.fn();
  const forWorkspace = jest.fn(
    (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
      work({ workspace: { findFirst }, membership: { findMany } }),
  );
  const service = new WorkspacesService({
    forWorkspace,
  } as unknown as PrismaService);

  beforeEach(() => jest.clearAllMocks());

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
});
