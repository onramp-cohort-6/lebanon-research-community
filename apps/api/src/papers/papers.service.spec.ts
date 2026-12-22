import type { Queue } from 'bullmq';
import type { PrismaService } from '../database/prisma.service';
import type { FilesService } from '../files/files.service';
import type { PaperLookup } from './paper-lookup';
import { PapersService } from './papers.service';

// The sweep for lookups stuck in PENDING (task-74). Which rows the query
// finds, and that a queued lookup is not run twice, are proved against real
// Postgres and Redis in test/papers.e2e-spec.ts.
describe('PapersService.requeueStuckLookups', () => {
  const findMany = jest.fn();
  const add = jest.fn();
  const service = new PapersService(
    { paper: { findMany } } as unknown as PrismaService,
    {} as FilesService,
    { add } as unknown as Queue,
    {} as Queue,
    {} as PaperLookup,
  );

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') });
    findMany.mockReset().mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
    add.mockReset().mockResolvedValue(undefined);
  });
  afterEach(() => jest.useRealTimers());

  it('asks for PENDING papers older than 5 minutes, oldest first, one batch', async () => {
    await service.requeueStuckLookups(50);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        lookupStatus: 'PENDING',
        createdAt: { lt: new Date('2026-12-22T11:55:00Z') },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
  });

  it('queues each under its own job id, so a queued one is not added twice', async () => {
    await expect(service.requeueStuckLookups()).resolves.toBe(2);

    expect(add.mock.calls).toEqual([
      ['lookup', { paperId: 'p1' }, { jobId: 'lookup-p1' }],
      ['lookup', { paperId: 'p2' }, { jobId: 'lookup-p2' }],
    ]);
  });

  it('carries on past a paper the queue refuses, and does not count it', async () => {
    add.mockRejectedValueOnce(new Error('Redis is down'));

    await expect(service.requeueStuckLookups()).resolves.toBe(1);

    expect(add).toHaveBeenCalledTimes(2);
  });
});
