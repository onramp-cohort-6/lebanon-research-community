import type { PrismaService } from '../database/prisma.service';
import { InstitutionRankingService } from './institution-ranking.service';

describe('InstitutionRankingService', () => {
  const tx = {
    $executeRaw: jest.fn(),
    institutionRanking: { deleteMany: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((run: (client: typeof tx) => unknown) => run(tx)),
    institutionRanking: { count: jest.fn(), findMany: jest.fn() },
  };
  const service = new InstitutionRankingService(
    prisma as unknown as PrismaService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('locks, clears and refills the table in one transaction', async () => {
    tx.$executeRaw.mockResolvedValueOnce(0).mockResolvedValueOnce(3);

    await expect(service.recompute()).resolves.toBe(3);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const [lock, insert] = tx.$executeRaw.mock.invocationCallOrder;
    const [clear] = tx.institutionRanking.deleteMany.mock.invocationCallOrder;
    expect(lock).toBeLessThan(clear!);
    expect(clear).toBeLessThan(insert!);
  });

  it.each([
    [0, true],
    [2, false],
  ])('with %i rows says empty: %s', async (count, empty) => {
    prisma.institutionRanking.count.mockResolvedValue(count);

    await expect(service.isEmpty()).resolves.toBe(empty);
  });

  it('returns each institution with its rank and count', async () => {
    const computedAt = new Date('2026-12-24T01:00:00Z');
    const organization = { id: 'a', name: 'A University', shortName: 'AU' };
    prisma.institutionRanking.findMany.mockResolvedValue([
      { rank: 1, verifiedCount: 4, computedAt, organization },
    ]);

    await expect(service.leaderboard(5)).resolves.toEqual({
      computedAt,
      institutions: [{ ...organization, rank: 1, verifiedCount: 4 }],
    });
    expect(prisma.institutionRanking.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 5 }),
    );
  });

  it('has no count time when nothing is ranked', async () => {
    prisma.institutionRanking.findMany.mockResolvedValue([]);

    await expect(service.leaderboard(10)).resolves.toEqual({
      computedAt: null,
      institutions: [],
    });
  });
});
