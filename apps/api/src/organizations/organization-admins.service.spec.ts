import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import { OrganizationAdminsService } from './organization-admins.service';

describe('OrganizationAdminsService.set', () => {
  const tx = {
    $queryRaw: jest.fn(),
    organizationAdmin: {
      findMany: jest.fn(),
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    user: { count: jest.fn() },
    auditLog: { createMany: jest.fn() },
  };
  const prisma = {
    forUser: jest.fn((_userId: string, work: (t: typeof tx) => unknown) =>
      work(tx),
    ),
  };
  const service = new OrganizationAdminsService(
    prisma as unknown as PrismaService,
  );

  // The caller's own rows, then the current admins, then the list returned
  const world = (mine: (string | null)[], current: string[]) => {
    tx.organizationAdmin.findMany
      .mockResolvedValueOnce(mine.map((unitId) => ({ unitId })))
      .mockResolvedValueOnce(current.map((userId) => ({ userId })))
      .mockResolvedValueOnce([]);
  };
  const set = (userIds: string[], previousUserIds: string[]) =>
    service.set('me', 'org-1', { userIds, previousUserIds });
  const nothingWritten = () => {
    expect(tx.organizationAdmin.createMany).not.toHaveBeenCalled();
    expect(tx.organizationAdmin.deleteMany).not.toHaveBeenCalled();
    expect(tx.auditLog.createMany).not.toHaveBeenCalled();
  };

  beforeEach(() => {
    jest.clearAllMocks();
    tx.organizationAdmin.findMany.mockReset();
    tx.$queryRaw.mockResolvedValue([{ id: 'org-1', status: 'ACTIVE' }]);
    tx.user.count.mockResolvedValue(1);
  });

  it('adds and removes the difference, one audit row each', async () => {
    world([null], ['me', 'old']);

    await set(['me', 'new'], ['old', 'me']);

    expect(tx.organizationAdmin.createMany).toHaveBeenCalledWith({
      data: [{ organizationId: 'org-1', userId: 'new' }],
    });
    expect(tx.organizationAdmin.deleteMany).toHaveBeenCalledWith({
      where: {
        organizationId: 'org-1',
        unitId: null,
        userId: { in: ['old'] },
      },
    });
    const audit = (action: string, userId: string) => ({
      actorId: 'me',
      workspaceId: null,
      action,
      detail: { organizationId: 'org-1', userId },
    });
    expect(tx.auditLog.createMany).toHaveBeenCalledWith({
      data: [
        audit('INSTITUTION_ADMIN_GRANTED', 'new'),
        audit('INSTITUTION_ADMIN_REMOVED', 'old'),
      ],
    });
  });

  it('writes nothing when nothing changes', async () => {
    world([null], ['me']);
    await set(['me'], ['me']);
    nothingWritten();
  });

  it.each([[['me']], [['me', 'gone']], [['me', 'other', 'gone']]])(
    'is a 409 when the caller saw %j',
    async (previous) => {
      world([null], ['me', 'other']);
      await expect(set(['me'], previous)).rejects.toThrow(ConflictException);
      nothingWritten();
    },
  );

  it('refuses a person who is unknown or not onboarded', async () => {
    world([null], ['me']);
    tx.user.count.mockResolvedValue(0);
    await expect(set(['me', 'ghost'], ['me'])).rejects.toThrow(
      BadRequestException,
    );
    nothingWritten();
  });

  it('checks the right after locking the institution', async () => {
    world([], ['other']);
    await expect(set(['me'], ['other'])).rejects.toThrow(NotFoundException);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.organizationAdmin.findMany.mock.invocationCallOrder[0] as number,
    );
    nothingWritten();
  });

  it('is a 403 for an admin of a unit only', async () => {
    world(['unit-1'], ['other']);
    await expect(set(['me'], ['other'])).rejects.toThrow(ForbiddenException);
    nothingWritten();
  });

  it('is a 404 while the institution is not active', async () => {
    tx.$queryRaw.mockResolvedValue([{ id: 'org-1', status: 'SUSPENDED' }]);
    world([null], ['me']);
    await expect(set(['me'], ['me'])).rejects.toThrow(NotFoundException);
    nothingWritten();
  });
});
