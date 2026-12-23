import { HttpException } from '@nestjs/common';
import { UnrecoverableError } from 'bullmq';
import type { AiService } from '../../ai/ai.service';
import type { PrismaService } from '../../database/prisma.service';
import type { StorageService } from '../../storage/storage.service';
import { LOOKUP_WAIT_MS, LOOKUP_WAITS } from '../papers.constants';
import { PaperIndexService, type PaperIndexJob } from './paper-index.service';
import * as textModule from './paper-text';
import { FakePaperPdfSource, type PaperPdfSource } from './paper-pdf-source';

// These tests parse real PDFs: under a full parallel run they can pass Jest's 5 s default (task-89)
jest.setTimeout(30_000);

const job: PaperIndexJob = {
  workspaceId: 'ws-1',
  workspacePaperId: 'wp-1',
  userId: 'user-1',
  runId: 'run-1',
};

type Member = { userId: string; role: 'ADMIN' | 'MODERATOR' | 'MEMBER' };

type Row = {
  id: string;
  paperId: string | null;
  title: string | null;
  pdfFileId: string | null;
  pdfFile: { objectKey: string } | null;
  paper: {
    title: string;
    abstract: string | null;
    doi: string | null;
    arxivId: string | null;
    lookupStatus: string;
  } | null;
};

const doiRow = (paper: Partial<NonNullable<Row['paper']>> = {}): Row => ({
  id: 'wp-1',
  paperId: 'p-1',
  title: null,
  pdfFileId: null,
  pdfFile: null,
  paper: {
    title: 'Cedar Growth',
    abstract: 'We measure how fast cedars grow. They grow slowly.',
    doi: '10.1000/cedar',
    arxivId: null,
    lookupStatus: 'FOUND',
    ...paper,
  },
});

function setup(
  row: Row | null,
  options: {
    embed?: jest.Mock;
    members?: Member[];
    existingChunks?: number;
  } = {},
) {
  const tx = {
    workspacePaper: {
      findFirst: jest.fn().mockResolvedValue(row),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    paperChunk: {
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      count: jest.fn().mockResolvedValue(options.existingChunks ?? 0),
    },
    $executeRaw: jest.fn().mockResolvedValue(1),
  };
  // Who is in the club, oldest first; by default the job's member, still in it
  const members = options.members ?? [{ userId: 'user-1', role: 'MODERATOR' }];
  const prisma = {
    membership: {
      findMany: jest.fn(
        ({ where }: { where: { OR: ({ userId: string } | object)[] } }) => {
          const asked = where.OR.flatMap((c) =>
            'userId' in c ? [c.userId] : [],
          );
          return Promise.resolve(
            members.filter(
              (m) => asked.includes(m.userId) || m.role !== 'MEMBER',
            ),
          );
        },
      ),
    },
    forWorkspace: jest.fn(
      (_w: string, _u: string, work: (t: typeof tx) => unknown) => work(tx),
    ),
  };
  const embed =
    options.embed ??
    jest.fn((_c: unknown, texts: string[]) =>
      Promise.resolve(texts.map(() => [0.1, 0.2])),
    );
  const storage = { read: jest.fn() };
  const arxivPdf = jest.fn((id: string) =>
    new FakePaperPdfSource().arxivPdf(id),
  );
  const pdfSource: PaperPdfSource = { arxivPdf };
  const indexQueue = { add: jest.fn().mockResolvedValue({}) };
  const deadQueue = { add: jest.fn().mockResolvedValue({}) };
  const service = new PaperIndexService(
    prisma as unknown as PrismaService,
    { embed } as unknown as AiService,
    storage as unknown as StorageService,
    pdfSource,
    indexQueue as never,
    deadQueue as never,
  );
  // The data written to workspace_paper, in order
  const writes = () =>
    tx.workspacePaper.updateMany.mock.calls.map(
      (call: [{ data: Record<string, unknown> }]) => call[0].data,
    );
  return {
    service,
    tx,
    prisma,
    embed,
    storage,
    arxivPdf,
    pdfSource,
    indexQueue,
    deadQueue,
    writes,
  };
}

describe('PaperIndexService.index', () => {
  it('indexes a DOI paper from its title and abstract, in the job scope', async () => {
    const t = setup(doiRow());

    await expect(t.service.index(job)).resolves.toBe('INDEXED');

    // Every database step runs as the member, in the paper's workspace
    for (const call of t.prisma.forWorkspace.mock.calls) {
      expect(call.slice(0, 2)).toEqual(['ws-1', 'user-1']);
    }
    expect(t.tx.paperChunk.deleteMany).toHaveBeenCalledWith({
      where: { workspacePaperId: 'wp-1' },
    });
    // One chunk: the title and the abstract, embedded as a document
    expect(t.embed).toHaveBeenCalledTimes(1);
    expect(t.embed).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'PAPER_INDEX',
        workspaceId: 'ws-1',
        userId: 'user-1',
      }),
      ['Cedar Growth. We measure how fast cedars grow. They grow slowly.'],
      'document',
    );
    expect(t.tx.$executeRaw).toHaveBeenCalledTimes(1);
    const [start, , stored, progress, done] = [
      t.writes()[0],
      null,
      t.writes()[1],
      t.writes()[2],
      t.writes()[3],
    ];
    expect(start).toEqual({
      indexStatus: 'INDEXING',
      indexFailureReason: null,
      indexedChunks: 0,
      totalChunks: null,
    });
    expect(stored).toMatchObject({ indexSource: 'ABSTRACT', totalChunks: 1 });
    expect(stored).not.toHaveProperty('title'); // only a draft takes a title
    expect(progress).toEqual({ indexedChunks: 1 });
    expect(done).toEqual({ indexStatus: 'INDEXED' });
  });

  it('waits for a DOI lookup that is still running, without touching the paper', async () => {
    const t = setup(doiRow({ lookupStatus: 'PENDING', abstract: null }));

    await expect(t.service.index(job)).resolves.toBe('WAITING');

    expect(t.indexQueue.add).toHaveBeenCalledWith(
      'index',
      { ...job, lookupWaits: 1 },
      { delay: LOOKUP_WAIT_MS, jobId: 'index-run-1-wait-1' },
    );
    expect(t.tx.workspacePaper.updateMany).not.toHaveBeenCalled();
    expect(t.embed).not.toHaveBeenCalled();
  });

  it('stops waiting after the last wait and fails for good with no abstract', async () => {
    const t = setup(doiRow({ lookupStatus: 'PENDING', abstract: null }));

    await expect(
      t.service.index({ ...job, lookupWaits: LOOKUP_WAITS }),
    ).rejects.toThrow(UnrecoverableError);
    expect(t.indexQueue.add).not.toHaveBeenCalled();
  });

  it('fails for good when a DOI paper has no abstract', async () => {
    const t = setup(doiRow({ abstract: '  ' }));

    const result = t.service.index(job);

    await expect(result).rejects.toThrow(UnrecoverableError);
    await expect(result).rejects.toThrow(/no abstract and no PDF/);
  });

  it("reads an arXiv paper's full text from arXiv, also when known by arXiv's DOI", async () => {
    const t = setup(doiRow({ doi: '10.48550/arXiv.1706.03762' }));

    await expect(t.service.index(job)).resolves.toBe('INDEXED');

    expect(t.arxivPdf).toHaveBeenCalledWith('1706.03762');
    expect(t.writes()[1]).toMatchObject({ indexSource: 'ARXIV_PDF' });
  });

  it('fails at once for an arXiv ID arXiv does not have, with no retries', async () => {
    const t = setup(doiRow({ doi: null, arxivId: '0000.12345' }));

    const result = t.service.index(job);

    await expect(result).rejects.toThrow(UnrecoverableError);
    await expect(result).rejects.toThrow(
      'arXiv has no paper with the ID 0000.12345, so there is no PDF to index.',
    );
  });

  it('lets arXiv being down be retried', async () => {
    const t = setup(doiRow({ doi: null, arxivId: '2401.00001' }));
    t.arxivPdf.mockRejectedValue(
      new Error('arXiv did not send the PDF (HTTP 503).'),
    );

    const error = await t.service.index(job).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UnrecoverableError);
  });

  it("gives a draft its PDF's title when it has none", async () => {
    const t = setup({
      id: 'wp-1',
      paperId: null,
      title: null,
      pdfFileId: 'f-1',
      pdfFile: { objectKey: 'workspaces/ws-1/papers/f-1' },
      paper: null,
    });
    t.storage.read.mockResolvedValue(
      await new FakePaperPdfSource().arxivPdf('2401.00001'),
    );

    await expect(t.service.index(job)).resolves.toBe('INDEXED');

    expect(t.writes()[1]).toMatchObject({
      indexSource: 'PDF',
      title: 'Fake arXiv paper 2401.00001',
    });
  });

  it("fails for good when the club's monthly AI calls are used up (decision Q2 B)", async () => {
    const limit = new HttpException(
      'This workspace used its 1000 AI calls for this month. They renew on 2027-01-01.',
      429,
    );
    const t = setup(doiRow(), { embed: jest.fn().mockRejectedValue(limit) });

    const result = t.service.index(job);

    await expect(result).rejects.toThrow(UnrecoverableError);
    await expect(result).rejects.toThrow(/renew on 2027-01-01/);
    expect(t.tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('lets any other model error be retried', async () => {
    const t = setup(doiRow(), {
      embed: jest.fn().mockRejectedValue(new Error('Gemini timed out')),
    });

    const error = await t.service.index(job).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(UnrecoverableError);
  });

  it('reads and writes only through the current run (review of #49)', async () => {
    const t = setup(doiRow());

    await t.service.index(job);

    expect(t.tx.workspacePaper.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'wp-1', indexRunId: 'run-1' } }),
    );
    for (const call of t.tx.workspacePaper.updateMany.mock.calls) {
      expect((call as [{ where: object }])[0].where).toEqual({
        id: 'wp-1',
        indexRunId: 'run-1',
      });
    }
  });

  it('stores nothing once a newer run has replaced this one', async () => {
    const t = setup(doiRow());
    // Retry started a new run while this job was embedding
    t.tx.workspacePaper.updateMany
      .mockResolvedValueOnce({ count: 1 }) // 1. INDEXING
      .mockResolvedValueOnce({ count: 1 }) // 4. text and total
      .mockResolvedValueOnce({ count: 0 }); // 5. progress: the run is gone

    await expect(t.service.index(job)).resolves.toBe('SKIPPED');
    expect(t.tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('acts as the oldest admin when the member who added the paper left (review of #49)', async () => {
    const t = setup(doiRow(), {
      members: [
        { userId: 'mod-1', role: 'MODERATOR' },
        { userId: 'admin-1', role: 'ADMIN' },
      ],
    });

    await expect(t.service.index(job)).resolves.toBe('INDEXED');

    for (const call of t.prisma.forWorkspace.mock.calls) {
      expect(call.slice(0, 2)).toEqual(['ws-1', 'admin-1']);
    }
  });

  it('runs a job queued before jobs named a member, as a moderator', async () => {
    const t = setup(doiRow(), {
      members: [{ userId: 'mod-1', role: 'MODERATOR' }],
    });
    const { userId: _none, runId: _old, ...oldJob } = job;

    await expect(t.service.index(oldJob)).resolves.toBe('INDEXED');

    expect(t.prisma.forWorkspace.mock.calls[0]!.slice(0, 2)).toEqual([
      'ws-1',
      'mod-1',
    ]);
    // Its run is the one before runs existed
    expect(t.tx.workspacePaper.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'wp-1', indexRunId: null } }),
    );
  });

  it('resumes a retry from the chunks already stored, without embedding them again (review of #49)', async () => {
    // 250 one-sentence paragraphs make 3 groups (100, 100, 50) at a 10-token
    // target; an earlier attempt stored the first 100
    const sections = [
      {
        number: '',
        heading: 'Body',
        isReferences: false,
        paragraphs: Array.from({ length: 250 }, (_, i) => ({
          id: `s0p${i}`,
          text: `Sentence number ${i}.`,
        })),
      },
    ];
    const t = setup(doiRow(), { existingChunks: 100 });
    jest
      .spyOn(t.service as never, 'extract')
      .mockResolvedValue({ source: 'PDF', sections, title: null } as never);
    jest.spyOn(textModule, 'chunkSections').mockReturnValue(
      Array.from({ length: 250 }, (_, i) => ({
        position: i,
        sectionHeading: 'Body',
        firstParagraphId: `s0p${i}`,
        lastParagraphId: `s0p${i}`,
        text: `Sentence number ${i}.`,
        tokenCount: 5,
      })),
    );

    await expect(t.service.index(job, 2)).resolves.toBe('INDEXED');

    // Groups 2 and 3 only: 150 chunks in 2 calls, none deleted
    expect(t.embed).toHaveBeenCalledTimes(2);
    expect(
      t.embed.mock.calls.map((c: unknown[]) => (c[1] as string[]).length),
    ).toEqual([100, 50]);
    expect(t.tx.paperChunk.deleteMany).not.toHaveBeenCalled();
    expect(t.writes()).toContainEqual({ indexedChunks: 250 });
  });

  it('starts over when an earlier attempt left a broken group', async () => {
    const t = setup(doiRow(), { existingChunks: 7 });

    await expect(t.service.index(job, 2)).resolves.toBe('INDEXED');

    expect(t.tx.paperChunk.deleteMany).toHaveBeenCalledTimes(1);
    expect(t.embed).toHaveBeenCalledTimes(1);
  });

  it('skips a paper removed from the library', async () => {
    const t = setup(null);
    await expect(t.service.index(job)).resolves.toBe('SKIPPED');
    expect(t.embed).not.toHaveBeenCalled();
  });
});

describe('PaperIndexService.fail', () => {
  it('shows the reason on the paper, and keeps a job out of tries on the dead-letter queue', async () => {
    const t = setup(doiRow());

    await t.service.fail(job, 'Indexing failed after 3 tries.', true);

    expect(t.writes()).toEqual([
      {
        indexStatus: 'FAILED',
        indexFailureReason: 'Indexing failed after 3 tries.',
      },
    ]);
    expect(t.deadQueue.add).toHaveBeenCalledWith('dead', {
      ...job,
      reason: 'Indexing failed after 3 tries.',
    });
  });

  it('keeps a failure for good off the dead-letter queue', async () => {
    const t = setup(doiRow());
    await t.service.fail(job, 'No text found in the PDF.', false);
    expect(t.deadQueue.add).not.toHaveBeenCalled();
  });
});

afterEach(() => jest.restoreAllMocks());
