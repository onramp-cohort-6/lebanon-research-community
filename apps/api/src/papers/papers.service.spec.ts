import type { Queue } from 'bullmq';
import { Logger } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import type { FilesService } from '../files/files.service';
import type { PaperDescribeService } from './describe/paper-describe.service';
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
    {} as PaperDescribeService,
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

// What a lookup job writes (task-74, CodeRabbit on PR 69)
describe('PapersService.lookup', () => {
  const findUnique = jest.fn();
  const update = jest.fn();
  const $transaction = jest.fn();
  const lookupClient = { lookup: jest.fn(), types: jest.fn() };
  const prisma = {
    paper: { findUnique, update },
    paperAuthor: { deleteMany: jest.fn(), createMany: jest.fn() },
    $transaction,
  };
  const service = new PapersService(
    prisma as unknown as PrismaService,
    {} as FilesService,
    {} as Queue,
    {} as Queue,
    lookupClient,
    {} as PaperDescribeService,
  );
  const details = {
    title: 'Cedar rings',
    abstract: 'bad \u0000 text',
    year: 2024,
    venue: null,
    authors: ['A. Author'],
  };

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    findUnique
      .mockReset()
      .mockResolvedValue({ id: 'p1', doi: '10.1/x', lookupStatus: 'PENDING' });
    update.mockReset().mockResolvedValue({});
    $transaction.mockReset();
    lookupClient.lookup.mockReset().mockResolvedValue(details);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each(['FOUND', 'NOT_FOUND'])(
    'does not look up a %s paper again (a sweep job that raced a finished lookup)',
    async (lookupStatus) => {
      findUnique.mockResolvedValue({ id: 'p1', doi: '10.1/x', lookupStatus });
      await expect(service.lookup('p1', false)).resolves.toBe('SKIPPED');
      expect(lookupClient.lookup).not.toHaveBeenCalled();
    },
  );

  it('retries a FAILED paper (added again)', async () => {
    findUnique.mockResolvedValue({
      id: 'p1',
      doi: '10.1/x',
      lookupStatus: 'FAILED',
    });
    $transaction.mockResolvedValue([]);
    await expect(service.lookup('p1', false)).resolves.toBe('FOUND');
  });

  it('a result that cannot be saved is retried, then FAILED on the last attempt', async () => {
    const refused = new Error('invalid byte sequence 0x00');
    $transaction.mockRejectedValue(refused);

    const failed = {
      where: { id: 'p1' },
      data: { lookupStatus: 'FAILED' },
    };
    await expect(service.lookup('p1', false)).rejects.toBe(refused);
    expect(update).not.toHaveBeenCalledWith(failed);

    await expect(service.lookup('p1', true)).resolves.toBe('FAILED');
    expect(update).toHaveBeenCalledWith(failed);
  });
});
