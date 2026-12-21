import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AchievementsService } from './achievements.service';
import { PrismaService } from '../database/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

// The owner's moves write only if the entry is still as it was read (task-12,
// CodeRabbit on #13). A race can't be timed end to end, so the database is
// mocked to answer what Postgres answers when another change got in first:
// the guarded update matches no row.
describe('AchievementsService: writes guarded against a change meanwhile', () => {
  let service: AchievementsService;
  const notifications = { create: jest.fn(), dispatch: jest.fn() };
  const prisma = {
    achievement: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      findUnique: jest.fn(),
    },
    organization: { findFirst: jest.fn() },
    organizationAdmin: { findFirst: jest.fn() },
    auditLog: { create: jest.fn() },
    forUser: jest.fn(),
    organizationUnit: { findFirst: jest.fn() },
  };
  const snapshot = (status: string) => ({
    id: 'a-1',
    status,
    organizationId: 'org-1',
    unitId: null,
  });
  const entry = { type: 'AWARD' as const, title: 'An award', year: 2024 };

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.organization.findFirst.mockResolvedValue({ id: 'org-1' });
    // resetAllMocks clears the implementation given at creation
    prisma.forUser.mockImplementation(
      (_id: string, work: (tx: unknown) => unknown) => work(prisma),
    );
    const module = await Test.createTestingModule({
      providers: [
        AchievementsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();
    service = module.get(AchievementsService);
  });

  it('an edit answers 409, and changes nothing, if the entry changed meanwhile', async () => {
    prisma.achievement.findFirst.mockResolvedValue(snapshot('SELF_REPORTED'));
    prisma.achievement.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.update('u-1', 'a-1', { ...entry, institutionId: 'org-1' }),
    ).rejects.toThrow(ConflictException);
    // The write is guarded by what was read: status, institution and unit
    expect(prisma.achievement.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'a-1',
          userId: 'u-1',
          status: 'SELF_REPORTED',
          organizationId: 'org-1',
          unitId: null,
        },
      }),
    );
    expect(prisma.achievement.findUniqueOrThrow).not.toHaveBeenCalled();
  });

  it('asking answers 409 if an edit removed the institution meanwhile', async () => {
    prisma.achievement.findFirst.mockResolvedValue(snapshot('SELF_REPORTED'));
    prisma.achievement.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.requestVerification('u-1', 'a-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('withdrawing answers 409 if an admin decided meanwhile', async () => {
    prisma.achievement.findFirst.mockResolvedValue(snapshot('PENDING'));
    prisma.achievement.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.withdraw('u-1', 'a-1')).rejects.toThrow(
      ConflictException,
    );
  });

  it('writes when nothing changed', async () => {
    prisma.achievement.findFirst.mockResolvedValue(snapshot('SELF_REPORTED'));
    prisma.achievement.updateMany.mockResolvedValue({ count: 1 });
    prisma.achievement.findUniqueOrThrow.mockResolvedValue({
      ...snapshot('PENDING'),
      type: 'AWARD',
      title: 'An award',
      year: 2024,
      proofUrl: null,
      rejectionReason: null,
      submittedAt: new Date(),
      reviewedAt: null,
      userId: 'u-1',
      organization: { id: 'org-1', name: 'Org', shortName: 'ORG' },
      unit: null,
      user: { id: 'u-1', name: 'Layla' },
    });
    const asked = await service.requestVerification('u-1', 'a-1');
    expect(asked.status).toBe('PENDING');
  });

  describe('review tells the owner', () => {
    const decided = (status: string) => ({
      ...snapshot(status),
      type: 'AWARD',
      title: 'An award',
      year: 2024,
      proofUrl: null,
      rejectionReason: null,
      submittedAt: new Date(),
      reviewedAt: new Date(),
      userId: 'u-1',
      organization: { id: 'org-1', name: 'AUB', shortName: 'AUB' },
      unit: null,
      user: { id: 'u-1', name: 'Layla' },
    });

    beforeEach(() => {
      prisma.achievement.findUnique.mockResolvedValue({
        ...snapshot('PENDING'),
        userId: 'u-1',
      });
      prisma.organizationAdmin.findFirst.mockResolvedValue({ id: 'adm' });
      prisma.achievement.updateMany.mockResolvedValue({ count: 1 });
      notifications.create.mockResolvedValue('n-1');
    });

    it('with the institution and title when verified, no club attached', async () => {
      prisma.achievement.findUniqueOrThrow.mockResolvedValue(
        decided('VERIFIED'),
      );

      await service.review('admin-1', 'a-1', {
        decision: 'VERIFY',
        submittedAt: new Date().toISOString(),
      });

      expect(notifications.create).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({
          userId: 'u-1',
          workspaceId: null,
          kind: 'ACHIEVEMENT_VERIFIED',
          text: 'AUB verified "An award"',
          href: '/achievements',
          email: true,
        }),
      );
      expect(notifications.dispatch).toHaveBeenCalledWith(['n-1'], null);
    });

    it('when rejected', async () => {
      prisma.achievement.findUniqueOrThrow.mockResolvedValue(
        decided('REJECTED'),
      );

      await service.review('admin-1', 'a-1', {
        decision: 'REJECT',
        reason: 'The link does not open',
        submittedAt: new Date().toISOString(),
      });

      expect(notifications.create).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({
          kind: 'ACHIEVEMENT_REJECTED',
          text: 'AUB did not verify "An award": The link does not open',
        }),
      );
    });

    it('not at all when the entry changed meanwhile', async () => {
      prisma.achievement.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.review('admin-1', 'a-1', {
          decision: 'VERIFY',
          submittedAt: new Date().toISOString(),
        }),
      ).rejects.toThrow(ConflictException);

      expect(notifications.create).not.toHaveBeenCalled();
      expect(notifications.dispatch).not.toHaveBeenCalled();
    });
  });
});
