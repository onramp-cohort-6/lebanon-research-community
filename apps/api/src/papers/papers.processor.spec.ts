import { Logger } from '@nestjs/common';
import { UnrecoverableError, type Job } from 'bullmq';
import { AiProviderError } from '../ai/ai-provider';
import type {
  PaperDescribeJob,
  PaperDescribeService,
} from './describe/paper-describe.service';
import type {
  PaperIndexJob,
  PaperIndexService,
} from './indexing/paper-index.service';
import {
  PaperDescribeProcessor,
  PaperIndexProcessor,
  PaperLookupProcessor,
} from './papers.processor';
import type { PaperLookupJob, PapersService } from './papers.service';

const data: PaperIndexJob = {
  workspaceId: 'ws-1',
  workspacePaperId: 'wp-1',
  userId: 'user-1',
  runId: 'run-1',
};
const jobAt = (attemptsMade: number) =>
  ({
    id: 'j1',
    data,
    attemptsMade,
    opts: { attempts: 3 },
  }) as Job<PaperIndexJob>;

describe('PaperIndexProcessor', () => {
  it('passes the attempt number, so a retry resumes', async () => {
    const indexing = { index: jest.fn().mockResolvedValue('INDEXED') };
    const processor = new PaperIndexProcessor(
      indexing as unknown as PaperIndexService,
    );

    await processor.process(jobAt(1));

    expect(indexing.index).toHaveBeenCalledWith(data, 2);
  });

  it('ends a job that failed for good with its own error, even when recording the failure fails (review of #49)', async () => {
    const final = new UnrecoverableError('No text found in the PDF.');
    const indexing = {
      index: jest.fn().mockRejectedValue(final),
      fail: jest.fn().mockRejectedValue(new Error('database blip')),
    };
    const processor = new PaperIndexProcessor(
      indexing as unknown as PaperIndexService,
    );

    // The UnrecoverableError, not the blip: BullMQ must not retry it
    await expect(processor.process(jobAt(0))).rejects.toBe(final);
    expect(indexing.fail).toHaveBeenCalledWith(
      data,
      'No text found in the PDF.',
      false,
    );
  });

  it('records the failure after the last try, for the dead-letter queue', async () => {
    const indexing = {
      index: jest.fn().mockRejectedValue(new Error('Gemini timed out')),
      fail: jest.fn().mockResolvedValue(undefined),
    };
    const processor = new PaperIndexProcessor(
      indexing as unknown as PaperIndexService,
    );

    await expect(processor.process(jobAt(2))).rejects.toThrow(
      'Gemini timed out',
    );
    expect(indexing.fail).toHaveBeenCalledWith(
      data,
      'Indexing failed after 3 tries. Try again later.',
      true,
    );
  });
});

describe('PaperLookupProcessor', () => {
  it('runs the sweep for a scheduled sweep job, not a lookup (task-74)', async () => {
    const papers = {
      lookup: jest.fn(),
      requeueStuckLookups: jest.fn().mockResolvedValue(3),
      fillTypes: jest.fn().mockResolvedValue(7),
    };
    const processor = new PaperLookupProcessor(
      papers as unknown as PapersService,
      {} as PaperDescribeService,
    );

    await expect(
      processor.process({ name: 'sweep', data: {} } as Job<PaperLookupJob>),
    ).resolves.toBe('queued 3, asked the type of 7');
    expect(papers.lookup).not.toHaveBeenCalled();
  });

  // SKIPPED: the try before saved the details but could not queue
  it.each([
    ['FOUND', 1],
    ['SKIPPED', 1],
    ['NOT_FOUND', 0],
    ['FAILED', 0],
  ])(
    'after a lookup that ends %s, asks for %i description',
    async (status, times) => {
      jest.spyOn(Logger.prototype, 'log').mockImplementation();
      const request = jest.fn();
      const processor = new PaperLookupProcessor(
        {
          lookup: jest.fn().mockResolvedValue(status),
        } as unknown as PapersService,
        { request } as unknown as PaperDescribeService,
      );
      await processor.process({
        name: 'lookup',
        data: { paperId: 'p1' },
        attemptsMade: 0,
        opts: {},
      } as Job<PaperLookupJob>);
      expect(request).toHaveBeenCalledTimes(times);
    },
  );
});

describe('PaperDescribeProcessor', () => {
  it.each([
    ['REFUSED', true],
    ['RATE_LIMITED', false],
  ] as const)('a %s call ends the job for good: %s', async (status, final) => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const describing = {
      describe: jest.fn().mockRejectedValue(new AiProviderError(status, 'no')),
    };
    const processor = new PaperDescribeProcessor(
      describing as unknown as PaperDescribeService,
    );
    const error: unknown = await processor
      .process({ data: { paperId: 'p1' }, attemptsMade: 0, opts: {} } as never)
      .catch((e: unknown) => e);
    expect(error instanceof UnrecoverableError).toBe(final);
  });

  it.each([
    [1, false],
    [2, true],
  ])('after %i failed tries, says it is the last: %s', async (made, last) => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const describe = jest.fn().mockResolvedValue('DESCRIBED');
    await new PaperDescribeProcessor({
      describe,
    } as unknown as PaperDescribeService).process({
      data: { paperId: 'p1' },
      attemptsMade: made,
      opts: { attempts: 3 },
    } as Job<PaperDescribeJob>);
    expect(describe).toHaveBeenCalledWith('p1', last);
  });
});
