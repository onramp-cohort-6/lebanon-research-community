import { UnrecoverableError, type Job } from 'bullmq';
import type {
  PaperIndexJob,
  PaperIndexService,
} from './indexing/paper-index.service';
import { PaperIndexProcessor, PaperLookupProcessor } from './papers.processor';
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
    };
    const processor = new PaperLookupProcessor(
      papers as unknown as PapersService,
    );

    await expect(
      processor.process({ name: 'sweep', data: {} } as Job<PaperLookupJob>),
    ).resolves.toBe('queued 3');
    expect(papers.lookup).not.toHaveBeenCalled();
  });
});
