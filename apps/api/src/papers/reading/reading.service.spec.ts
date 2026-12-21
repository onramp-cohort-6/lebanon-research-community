import { ConflictException, NotFoundException } from '@nestjs/common';
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import type { ChatRequest } from '../../ai/ai-provider';
import type { AiService } from '../../ai/ai.service';
import type { WorkspaceScope } from '../../auth/guards/workspace.guard';
import type { PrismaService } from '../../database/prisma.service';
import type { ReaderSection } from '../indexing/paper-text';
import { ReadingService, type ReadingEvent } from './reading.service';

const scope: WorkspaceScope = {
  workspaceId: 'w1',
  userId: 'u1',
  role: 'MEMBER',
};

const sections: ReaderSection[] = [
  {
    number: '1',
    heading: 'Intro',
    isReferences: false,
    paragraphs: [{ id: 's1p1', text: 'Cedars grow.' }],
  },
];

const line = (heading: string, text: string, cite: string[]) =>
  `${JSON.stringify({ heading, text, cite })}\n`;

type UpdateCall = [
  { data: { status?: string; updatedAt?: Date; blocks?: unknown[] } },
];

type Row = { status: string; blocks: unknown; updatedAt: Date } | null;

function setup(
  options: {
    paper?: object | null;
    cache?: Row[]; // what each read of the cache row returns, last one repeats
    claims?: (string | null)[]; // what each claim returns, last one repeats
    answer?: () => AsyncGenerator<string>;
  } = {},
) {
  const cache = [...(options.cache ?? [null])];
  const claims = [...(options.claims ?? ['sum-1'])];
  const nextOf = <T>(list: T[]) => (list.length > 1 ? list.shift()! : list[0]!);
  const paper =
    options.paper === undefined
      ? {
          title: null,
          indexStatus: 'INDEXED',
          readerText: sections,
          paper: { title: 'Cedar Growth' },
        }
      : options.paper;
  const tx = {
    workspacePaper: { findFirst: jest.fn().mockResolvedValue(paper) },
    paperSummary: {
      findFirst: jest.fn(() => Promise.resolve(nextOf(cache))),
      updateMany: jest.fn<Promise<{ count: number }>, UpdateCall>(() =>
        Promise.resolve({ count: 1 }),
      ),
    },
    $queryRaw: jest.fn(() => {
      const id = nextOf(claims);
      return Promise.resolve(id ? [{ id }] : []);
    }),
  };
  const prisma = {
    forWorkspace: jest.fn(
      (_w: string, _u: string, work: (t: typeof tx) => unknown) => work(tx),
    ),
  };
  const streamChat = jest.fn<AsyncGenerator<string>, [unknown, ChatRequest]>(
    options.answer ??
      async function* () {
        await Promise.resolve();
        yield line('Problem', 'It is slow.', ['s1p1']);
      },
  );
  const service = new ReadingService(
    prisma as unknown as PrismaService,
    { streamChat } as unknown as AiService,
  );
  Object.assign(service.timing, { pollMs: 1, waitMs: 5_000, touchMs: 5 });
  return { service, tx, streamChat };
}

const collect = async (events: AsyncIterable<ReadingEvent>) => {
  const all: ReadingEvent[] = [];
  for await (const e of events) all.push(e);
  return all;
};
const readyRow = {
  status: 'READY',
  blocks: [{ heading: 'Problem', points: [] }],
  updatedAt: new Date('2026-12-21T10:00:00Z'),
};
const savedWith = (tx: ReturnType<typeof setup>['tx'], status: string) =>
  tx.paperSummary.updateMany.mock.calls.some(
    (c) => c[0].data.status === status,
  );

describe('ReadingService.read', () => {
  it('404 for a paper the club does not have', async () => {
    const { service } = setup({ paper: null });
    await expect(service.read(scope, 'p1', 'SUMMARY')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('409 until the paper is indexed and has text', async () => {
    for (const paper of [
      {
        title: 'x',
        indexStatus: 'INDEXING',
        readerText: sections,
        paper: null,
      },
      { title: 'x', indexStatus: 'INDEXED', readerText: [], paper: null },
      { title: 'x', indexStatus: 'INDEXED', readerText: null, paper: null },
    ]) {
      const { service } = setup({ paper });
      await expect(service.read(scope, 'p1', 'SUMMARY')).rejects.toBeInstanceOf(
        ConflictException,
      );
    }
  });

  it('serves a READY row from the cache without calling the model', async () => {
    const { service, streamChat } = setup({ cache: [readyRow] });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    expect(out).toMatchObject({
      kind: 'ready',
      summary: { mode: 'SUMMARY', cached: true },
    });
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('claims, streams points and saves READY', async () => {
    const { service, tx, streamChat } = setup();
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind !== 'generating') throw new Error(out.kind);
    const events = await collect(out.events);
    expect(events.map((e) => e.type)).toEqual(['point', 'done']);
    expect(events[1]).toMatchObject({
      type: 'done',
      summary: { cached: false, blocks: [{ heading: 'Problem' }] },
    });
    expect(streamChat).toHaveBeenCalledTimes(1);
    expect(streamChat.mock.calls[0]![0]).toMatchObject({
      feature: 'PAPER_SUMMARY',
      userId: 'u1',
      workspaceId: 'w1',
    });
    expect(savedWith(tx, 'READY')).toBe(true);
  });

  it('uses the draft title, then Untitled, in the prompt', async () => {
    const { service, streamChat } = setup({
      paper: {
        title: 'My draft',
        indexStatus: 'INDEXED',
        readerText: sections,
        paper: null,
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind === 'generating') await collect(out.events);
    expect(streamChat.mock.calls[0]![1].messages[0]!.text).toContain(
      'Title: My draft',
    );
  });

  it('waits for the row when another request holds it', async () => {
    const { service, streamChat } = setup({
      claims: [null],
      cache: [
        { status: 'GENERATING', blocks: null, updatedAt: new Date() },
        { status: 'GENERATING', blocks: null, updatedAt: new Date() },
        { status: 'GENERATING', blocks: null, updatedAt: new Date() },
        readyRow,
      ],
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    expect(out).toMatchObject({ kind: 'wait', summary: { cached: true } });
    expect(streamChat).not.toHaveBeenCalled();
  });

  it('gives up with 503 when the other request never finishes', async () => {
    const { service } = setup({
      claims: [null],
      cache: [{ status: 'GENERATING', blocks: null, updatedAt: new Date() }],
    });
    service.timing.waitMs = 50; // it only has to run out
    await expect(service.read(scope, 'p1', 'SUMMARY')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('takes over after the other request FAILED', async () => {
    const failed = { status: 'FAILED', blocks: null, updatedAt: new Date() };
    // The first claim loses; the wait sees FAILED; the second claim wins
    const { service, streamChat } = setup({
      claims: [null, 'sum-2'],
      cache: [{ ...failed, status: 'GENERATING' }, failed],
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    expect(out.kind).toBe('generating');
    if (out.kind === 'generating') await collect(out.events);
    expect(streamChat).toHaveBeenCalledTimes(1);
  });

  it('503 when it cannot take over a FAILED row either', async () => {
    const failed = { status: 'FAILED', blocks: null, updatedAt: new Date() };
    const { service } = setup({
      claims: [null],
      cache: [{ ...failed, status: 'GENERATING' }, failed],
    });
    await expect(service.read(scope, 'p1', 'SUMMARY')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('tries to insert, then to take over a FAILED or stale row', async () => {
    // The claim is one transaction: insert, then conditional update (SQL
    // checked end to end in the e2e suite); here, that both are tried in order
    const { service, tx } = setup({
      claims: ['sum-1'],
      cache: [{ status: 'FAILED', blocks: null, updatedAt: new Date() }],
    });
    tx.$queryRaw
      .mockImplementationOnce(() => Promise.resolve([]))
      .mockImplementationOnce(() => Promise.resolve([{ id: 'sum-1' }]));
    const out = await service.read(scope, 'p1', 'SUMMARY');
    expect(out.kind).toBe('generating');
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    const sql = tx.$queryRaw.mock.calls
      .map((c) => (c as unknown as [string[]])[0].join('?'))
      .join('\n');
    expect(sql).toContain("'FAILED'");
    expect(sql).toContain("interval '1 second'");
    expect(sql).toContain('"workspace_id" =');
  });

  it('marks the row FAILED and sends an error when the model fails', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('Problem', 'Half.', ['s1p1']);
        throw new Error('provider down');
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind !== 'generating') throw new Error(out.kind);
    const events = await collect(out.events);
    expect(events.map((e) => e.type)).toEqual(['point', 'error']);
    expect(savedWith(tx, 'FAILED')).toBe(true);
    expect(savedWith(tx, 'READY')).toBe(false);
  });

  it('shows the monthly quota message and marks the row FAILED', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        yield await Promise.reject(
          new HttpException('This workspace used its AI calls.', 429),
        );
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind !== 'generating') throw new Error(out.kind);
    expect(await collect(out.events)).toEqual([
      { type: 'error', message: 'This workspace used its AI calls.' },
    ]);
    expect(savedWith(tx, 'FAILED')).toBe(true);
  });

  it('fails when a SUMMARY has no cited point', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('Problem', 'No citation.', []);
        yield line('Method', 'Bad citation.', ['s9p9']);
        yield 'junk\n';
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind !== 'generating') throw new Error(out.kind);
    const events = await collect(out.events);
    expect(events.map((e) => e.type)).toEqual(['error']);
    expect(savedWith(tx, 'FAILED')).toBe(true);
  });

  it('still saves when nobody reads the events', async () => {
    let finish = () => {};
    const gate = new Promise<void>((resolve) => (finish = resolve));
    const { service, tx } = setup({
      answer: async function* () {
        await Promise.resolve();
        yield line('Problem', 'One.', ['s1p1']);
        await gate;
        yield line('Method', 'Two.', ['s1p1']);
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    expect(out.kind).toBe('generating'); // and the caller walks away
    finish();
    for (let i = 0; i < 50 && !savedWith(tx, 'READY'); i++) {
      await new Promise((r) => setTimeout(r, 5));
    }
    expect(savedWith(tx, 'READY')).toBe(true);
    const saved = tx.paperSummary.updateMany.mock.calls.find(
      (c) => c[0].data.status === 'READY',
    );
    expect(saved?.[0].data.blocks).toHaveLength(2);
  });

  it('touches the row while a long generation runs', async () => {
    const { service, tx } = setup({
      answer: async function* () {
        await new Promise((r) => setTimeout(r, 30));
        yield line('Problem', 'One.', ['s1p1']);
      },
    });
    const out = await service.read(scope, 'p1', 'SUMMARY');
    if (out.kind === 'generating') await collect(out.events);
    const touched = tx.paperSummary.updateMany.mock.calls.filter(
      (c) => c[0].data.updatedAt,
    );
    expect(touched.length).toBeGreaterThan(0);
  });
});
