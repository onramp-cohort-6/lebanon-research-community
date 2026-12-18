import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AchievementsService } from './achievements.service';
import { PrismaService } from '../database/prisma.service';

// The owner's moves write only if the entry is still as it was read (task-12,
// CodeRabbit on #13). A race can't be timed end to end, so the database is
// mocked to answer what Postgres answers when another change got in first:
// the guarded update matches no row.
describe('AchievementsService: writes guarded against a change meanwhile', () => {
  let service: AchievementsService;
  const prisma = {
    achievement: {
      findFirst: jest.fn(),
      updateMany: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    organization: { findFirst: jest.fn() },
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
    const module = await Test.createTestingModule({
      providers: [
        AchievementsService,
        { provide: PrismaService, useValue: prisma },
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
});
