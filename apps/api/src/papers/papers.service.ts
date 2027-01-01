import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type {
  PaperAddRequest,
  PaperReaderResponse,
  PaperType,
  WorkspacePaperListResponse,
  WorkspacePaperResponse,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import type { WorkspaceTx } from '../database/workspace-scope';
import { FilesService } from '../files/files.service';
import { ONLY_MODERATORS_ADD, canAddPapers } from '../workspaces/club-rules';
import { fileContentPath } from '../files/file-paths';
import { normalizeArxivId, normalizeDoi } from './paper-identifiers';
import type {
  PaperDetails,
  PaperIdentifier,
  PaperLookup,
} from './paper-lookup';
import { paperTypeOf } from './paper-type';
import { PaperDescribeService } from './describe/paper-describe.service';
import type { PaperIndexJob } from './indexing/paper-index.service';
import type { ReaderSection } from './indexing/paper-text';
import {
  MAX_TITLE_LENGTH,
  PAPER_INDEX_QUEUE,
  PAPER_JOBS,
  PAPER_LOOKUP,
  PAPER_LOOKUP_QUEUE,
  STUCK_LOOKUP_AFTER_MS,
  TYPES_PER_REQUEST,
  TYPES_REQUESTS_PER_SWEEP,
} from './papers.constants';

export interface PaperLookupJob {
  paperId: string; // a public catalog row, no workspace
}

export const paperInclude = {
  workspace: { select: { id: true, slug: true, name: true } },
  paper: {
    include: {
      authors: { orderBy: { position: 'asc' } },
      subtopics: {
        select: { subtopic: { select: { topic: { select: { slug: true } } } } },
      },
    },
  },
  addedBy: { select: { id: true, name: true } },
  // Only the notes the caller can see: row-level security hides the others'
  // private ones from this count (task-31)
  _count: { select: { notes: { where: { deletedAt: null } } } },
} satisfies Prisma.WorkspacePaperInclude;

// The reader's text can be hundreds of KB a paper: only the reader loads it
export const paperOmit = {
  readerText: true,
} satisfies Prisma.WorkspacePaperOmit;

type PaperRow = Prisma.WorkspacePaperGetPayload<{
  include: typeof paperInclude;
  omit: typeof paperOmit;
}>;

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string }).code === 'P2002';

export function toResponse(row: PaperRow): WorkspacePaperResponse {
  const paper = row.paper;
  return {
    id: row.id,
    workspace: row.workspace,
    // A draft has no catalog entry: its title is read from the PDF by
    // indexing (task-20); until then it is Untitled (ARCHITECTURE.md, Dec 18)
    title: paper?.title ?? row.title ?? 'Untitled',
    authors: paper?.authors.map((a) => a.name) ?? [],
    venue: paper?.venue ?? null,
    year: paper?.year ?? null,
    doi: paper?.doi ?? null,
    arxivId: paper?.arxivId ?? null,
    topics: [
      ...new Set(paper?.subtopics.map((s) => s.subtopic.topic.slug) ?? []),
    ],
    isDraft: paper === null,
    lookupStatus: (paper?.lookupStatus ??
      null) as WorkspacePaperResponse['lookupStatus'], // paper_lookup_status_check
    pdfUrl: row.pdfFileId ? fileContentPath(row.pdfFileId) : null,
    index: {
      status: row.indexStatus as WorkspacePaperResponse['index']['status'], // workspace_paper_index_status_check
      indexedChunks: row.indexedChunks,
      totalChunks: row.totalChunks,
      failureReason: row.indexFailureReason,
      source: row.indexSource as WorkspacePaperResponse['index']['source'], // workspace_paper_index_source_check
    },
    ratingAverage: null, // ratings and collections come with later tasks
    noteCount: row._count.notes,
    collections: [],
    addedBy: row.addedBy
      ? { id: row.addedBy.id, name: row.addedBy.name ?? 'A member' }
      : null,
    addedAt: row.createdAt.toISOString(),
  };
}

/** The workspace's private library (task-17, PROJECT_CONTEXT.md 4.5). */
@Injectable()
export class PapersService {
  private readonly logger = new Logger(PapersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
    @InjectQueue(PAPER_LOOKUP_QUEUE) private readonly lookupQueue: Queue,
    @InjectQueue(PAPER_INDEX_QUEUE) private readonly indexQueue: Queue,
    @Inject(PAPER_LOOKUP) private readonly lookupClient: PaperLookup,
    private readonly describing: PaperDescribeService,
  ) {}

  async list(scope: WorkspaceScope): Promise<WorkspacePaperListResponse> {
    const rows = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      (tx) =>
        tx.workspacePaper.findMany({
          include: paperInclude,
          omit: paperOmit,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        }),
    );
    return { papers: rows.map(toResponse), total: rows.length };
  }

  async reader(
    scope: WorkspaceScope,
    workspacePaperId: string,
  ): Promise<PaperReaderResponse> {
    const { row, readerText } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => ({
        row: await this.find(tx, workspacePaperId),
        // Only the reader loads the text (it can be hundreds of KB)
        readerText: (
          await tx.workspacePaper.findFirst({
            where: { id: workspacePaperId },
            select: { readerText: true },
          })
        )?.readerText,
      }),
    );
    // The sections indexing read (task-20), with paragraph ids for
    // citations; empty until it has run. An abstract-only paper's one
    // section is its abstract, which the abstract card already shows.
    const read =
      row.indexSource === 'ABSTRACT'
        ? []
        : ((readerText as ReaderSection[] | null | undefined) ?? []);
    // When the full text has its own Abstract section, the reader shows that
    // (its paragraphs keep the ids citations point at) and no separate card,
    // so the abstract appears once (review of #50)
    const hasAbstract = read.some((s) => /^abstract$/i.test(s.heading));
    // Which of the reader's own lists hold it, for the save button (task-33)
    const { paperId } = row;
    const holding = paperId
      ? await this.prisma.forUser(scope.userId, (tx) =>
          tx.collectionPaper.findMany({
            where: { userId: scope.userId, paperId },
            select: { collectionId: true },
          }),
        )
      : [];
    return {
      paper: toResponse(row),
      paperId,
      viewerCollectionIds: holding.map((h) => h.collectionId),
      abstract: hasAbstract ? '' : (row.paper?.abstract ?? ''),
      sections: read.map(({ number, heading, paragraphs }) => ({
        number,
        heading,
        paragraphs,
      })),
    };
  }

  /**
   * Retry: queues indexing again for a paper whose indexing failed, as the
   * member who pressed it (task-20). Any member may, since a failed paper
   * blocks everyone's AI features on it; only a failed one, so nobody can
   * re-run a healthy paper and spend the club's AI calls.
   */
  async reindex(
    scope: WorkspaceScope,
    workspacePaperId: string,
  ): Promise<WorkspacePaperResponse> {
    const runId = randomUUID();
    const row = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const found = await this.find(tx, workspacePaperId);
        if (found.indexStatus !== 'FAILED') {
          throw new ConflictException(
            'Only a paper whose indexing failed can be retried.',
          );
        }
        // Only the FAILED row moves, so two Retry clicks queue one job
        const moved = await tx.workspacePaper.updateMany({
          where: { id: workspacePaperId, indexStatus: 'FAILED' },
          data: {
            indexStatus: 'QUEUED',
            indexRunId: runId, // a new run: a job of the old one stops
            indexFailureReason: null,
            indexedChunks: 0,
            totalChunks: null,
          },
        });
        if (moved.count === 0) {
          throw new ConflictException(
            'Only a paper whose indexing failed can be retried.',
          );
        }
        return this.find(tx, workspacePaperId);
      },
    );
    const queued = await this.queueIndex({
      workspaceId: scope.workspaceId,
      workspacePaperId,
      userId: scope.userId,
      runId,
    });
    if (!queued) {
      // queueIndex put the paper back to FAILED, so Retry works again
      throw new ServiceUnavailableException(
        'Indexing could not be started. Try again in a moment.',
      );
    }
    return toResponse(row);
  }

  /**
   * Adds a published paper by DOI or arXiv id, or a draft by its uploaded
   * PDF. Details of a published paper are looked up in the background, and
   * every new copy queues its indexing job (ARCHITECTURE.md, Dec 18).
   */
  async add(
    scope: WorkspaceScope,
    body: PaperAddRequest,
  ): Promise<WorkspacePaperResponse> {
    const identifier = body.source === 'PDF' ? null : this.identifier(body);
    this.logger.log(
      `add ${body.source} to workspace ${scope.workspaceId} by ${scope.userId}`,
    );
    const runId = randomUUID(); // the first indexing run of this copy
    let created: { row: PaperRow; lookup: boolean; describe: boolean };
    try {
      created = await this.prisma.forWorkspace(
        scope.workspaceId,
        scope.userId,
        async (tx) => {
          await this.requireCanAdd(tx, scope);
          if (!identifier) {
            const fileId = (body as { fileId: string }).fileId;
            // FOR SHARE: the hourly cleanup claims a file under a row lock
            // (app.claim_abandoned_file), so it waits for this paper, or this
            // waits for the claim and then finds the file no longer READY.
            // Raw SQL, so the workspace filter is written here (AGENTS.md).
            const [file] = await tx.$queryRaw<{ id: string }[]>`
              SELECT id::text AS id FROM stored_file
              WHERE id = ${fileId}::uuid AND workspace_id = ${scope.workspaceId}::uuid
                AND owner_id = ${scope.userId}::uuid
                AND purpose = 'PAPER_PDF' AND status = 'READY'
              FOR SHARE`;
            if (!file) {
              throw new BadRequestException(
                'Upload the PDF to this library first, then add it.',
              );
            }
            const row = await tx.workspacePaper.create({
              data: {
                workspaceId: scope.workspaceId, // the scope checks it too
                pdfFileId: file.id,
                addedById: scope.userId,
                indexRunId: runId,
              },
              include: paperInclude,
              omit: paperOmit,
            });
            return { row, lookup: false, describe: false };
          }
          const paper = await this.catalogEntry(tx, identifier);
          const row = await tx.workspacePaper.create({
            data: {
              workspaceId: scope.workspaceId, // the scope checks it too
              paperId: paper.id,
              addedById: scope.userId,
              indexRunId: runId,
            },
            include: paperInclude,
            omit: paperOmit,
          });
          // A new entry, or one whose earlier lookup failed, is looked up
          return {
            row,
            lookup: ['PENDING', 'FAILED'].includes(paper.lookupStatus),
            // Found before, but its AI description never came
            describe: paper.lookupStatus === 'FOUND' && paper.takeaway === null,
          };
        },
      );
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('This paper is already in this library.');
      }
      throw error;
    }

    const { row, lookup, describe } = created;
    if (lookup && row.paperId) await this.queueLookup(row.paperId);
    if (describe && row.paperId) await this.queueDescription(row.paperId);
    await this.queueIndex({
      workspaceId: scope.workspaceId,
      workspacePaperId: row.id,
      userId: scope.userId,
      runId,
    });
    return toResponse(row);
  }

  /**
   * By the club's setting (task-117), read in the transaction that adds the
   * paper, so a change an admin saved just before already counts.
   */
  private async requireCanAdd(tx: WorkspaceTx, scope: WorkspaceScope) {
    const club = await tx.workspace.findFirst({
      select: { paperAddPolicy: true },
    });
    // Deleted between the guard's check and this read
    if (!club) throw new NotFoundException('Workspace not found.');
    if (!canAddPapers(scope.role, club.paperAddPolicy)) {
      throw new ForbiddenException(ONLY_MODERATORS_ADD);
    }
  }

  /** Removes a paper from this library; a draft's PDF goes with it. */
  async remove(scope: WorkspaceScope, workspacePaperId: string): Promise<void> {
    const pdf = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const row = await this.find(tx, workspacePaperId);
        const file =
          row.paperId === null && row.pdfFileId
            ? await tx.storedFile.findFirst({
                where: { id: row.pdfFileId },
                select: { id: true, objectKey: true, ownerId: true },
              })
            : null;
        await tx.workspacePaper.deleteMany({ where: { id: row.id } });
        return file;
      },
    );
    this.logger.log(
      `removed paper ${workspacePaperId} from workspace ${scope.workspaceId}`,
    );
    // Storage is not database work, so it runs after the transaction
    if (pdf) await this.files.remove(pdf, scope);
  }

  /**
   * Fills a catalog entry from Crossref or arXiv (the lookup job). Returns
   * the status written. A service failure is thrown, so the job retries;
   * `lastAttempt` records it as FAILED instead, and so does a result that
   * cannot be saved, so a paper never stays PENDING for the sweep to
   * retry forever.
   */
  async lookup(paperId: string, lastAttempt: boolean): Promise<string> {
    const paper = await this.prisma.paper.findUnique({
      where: { id: paperId },
    });
    // FOUND and NOT_FOUND are final: a sweep job that raced a finished
    // lookup does not ask Crossref or arXiv again. FAILED is retried when the
    // paper is added again.
    if (
      !paper ||
      paper.lookupStatus === 'FOUND' ||
      paper.lookupStatus === 'NOT_FOUND'
    ) {
      return 'SKIPPED';
    }
    const id: PaperIdentifier = paper.doi
      ? { kind: 'DOI', value: paper.doi }
      : { kind: 'ARXIV', value: paper.arxivId! }; // paper_identifier_check
    let details: PaperDetails | null;
    try {
      details = await this.lookupClient.lookup(id);
    } catch (error) {
      this.logger.warn(
        `lookup ${id.kind} ${id.value} failed${lastAttempt ? ', giving up' : ', will retry'}: ${String(error)}`,
      );
      if (!lastAttempt) throw error;
      await this.prisma.paper.update({
        where: { id: paperId },
        data: { lookupStatus: 'FAILED' },
      });
      return 'FAILED';
    }
    if (!details) {
      await this.prisma.paper.update({
        where: { id: paperId },
        data: { lookupStatus: 'NOT_FOUND' },
      });
      this.logger.log(`lookup ${id.kind} ${id.value}: not found`);
      return 'NOT_FOUND';
    }
    // The catalog is public, so this runs outside any workspace
    try {
      await this.prisma.$transaction([
        this.prisma.paperAuthor.deleteMany({ where: { paperId } }),
        this.prisma.paperAuthor.createMany({
          data: details.authors.map((name, position) => ({
            paperId,
            position,
            name: name.slice(0, 300),
          })),
        }),
        this.prisma.paper.update({
          where: { id: paperId },
          data: {
            title: details.title.slice(0, MAX_TITLE_LENGTH),
            abstract: details.abstract,
            year: details.year,
            venue: details.venue,
            citationCount: details.citationCount,
            type: details.type,
            typeCheckedAt: new Date(),
            lookupStatus: 'FOUND',
          },
        }),
      ]);
    } catch (error) {
      // A value Postgres refuses (a NUL character in an abstract) fails the
      // same way every time: give up on the last attempt, as for a lookup
      this.logger.warn(
        `lookup ${id.kind} ${id.value} could not be saved${lastAttempt ? ', giving up' : ', will retry'}: ${String(error)}`,
      );
      if (!lastAttempt) throw error;
      await this.prisma.paper.update({
        where: { id: paperId },
        data: { lookupStatus: 'FAILED' },
      });
      return 'FAILED';
    }
    this.logger.log(
      `lookup ${id.kind} ${id.value}: found "${details.title.slice(0, 80)}", ${details.authors.length} authors`,
    );
    return 'FOUND';
  }

  /**
   * Queues the lookup again for catalog entries still PENDING after a while,
   * oldest first (the scheduled sweep, task-74). Returns how many were sent
   * to the queue: BullMQ quietly keeps the job already there for a paper whose
   * lookup is still waiting or running, so the count can include those.
   */
  async requeueStuckLookups(batchSize = 200): Promise<number> {
    // paper is the public catalog: no workspace and no row-level security
    const stuck = await this.prisma.paper.findMany({
      where: {
        lookupStatus: 'PENDING',
        createdAt: { lt: new Date(Date.now() - STUCK_LOOKUP_AFTER_MS) },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });
    let queued = 0;
    for (const { id } of stuck) {
      if (await this.queueLookup(id)) queued++;
    }
    if (stuck.length > 0) {
      this.logger.log(
        `sweep sent ${queued} of ${stuck.length} stuck lookups to the queue (one already waiting there is kept, not added twice)`,
      );
    }
    return queued;
  }

  /**
   * Finds out what papers saved without a type are (before task-115, or seeded), for
   * the label readers see. Part of the scheduled sweep; each paper is asked
   * for once, and one Crossref does not hold keeps no label.
   */
  async fillTypes(): Promise<number> {
    // arXiv holds preprints only, so nothing to ask there
    const { count } = await this.prisma.paper.updateMany({
      where: {
        lookupStatus: 'FOUND',
        type: null,
        typeCheckedAt: null,
        doi: null,
      },
      data: { type: 'PREPRINT', typeCheckedAt: new Date() },
    });
    let done = count;
    for (let i = 0; i < TYPES_REQUESTS_PER_SWEEP; i++) {
      const papers = await this.prisma.paper.findMany({
        where: {
          lookupStatus: 'FOUND',
          type: null,
          typeCheckedAt: null,
          doi: { not: null },
        },
        select: { id: true, doi: true },
        orderBy: { id: 'asc' },
        take: TYPES_PER_REQUEST,
      });
      if (papers.length === 0) break;
      await this.saveTypes(papers);
      done += papers.length;
    }
    return done;
  }

  /** The type of one paper saved before types were, when it is needed now. */
  async fillType(paperId: string): Promise<void> {
    const paper = await this.prisma.paper.findFirst({
      where: {
        id: paperId,
        lookupStatus: 'FOUND',
        type: null,
        typeCheckedAt: null,
        doi: { not: null },
      },
      select: { id: true, doi: true },
    });
    if (paper) await this.saveTypes([paper]);
  }

  private async saveTypes(papers: { id: string; doi: string | null }[]) {
    const types = await this.lookupClient.types(papers.map((p) => p.doi!));
    const byType = new Map<PaperType | null, string[]>();
    for (const { id, doi } of papers) {
      const type = types.has(doi!)
        ? types.get(doi!)!
        : paperTypeOf(doi!, undefined);
      byType.set(type, [...(byType.get(type) ?? []), id]);
    }
    const typeCheckedAt = new Date();
    for (const [type, ids] of byType) {
      await this.prisma.paper.updateMany({
        where: { id: { in: ids } },
        data: { type, typeCheckedAt },
      });
    }
  }

  private identifier(body: PaperAddRequest): PaperIdentifier {
    const { source, identifier } = body as {
      source: 'DOI' | 'ARXIV';
      identifier: string;
    };
    const value =
      source === 'DOI'
        ? normalizeDoi(identifier)
        : normalizeArxivId(identifier);
    if (!value) {
      throw new BadRequestException(
        source === 'DOI'
          ? 'That is not a DOI. It looks like 10.1145/3292500.3330701.'
          : 'That is not an arXiv ID. It looks like 2401.01234.',
      );
    }
    return { kind: source, value };
  }

  /** The one catalog row for this identifier, made if it is new. */
  async catalogEntry(tx: Pick<WorkspaceTx, 'paper'>, id: PaperIdentifier) {
    const where = id.kind === 'DOI' ? { doi: id.value } : { arxivId: id.value };
    // Insert or keep (ON CONFLICT DO NOTHING), then read: two clubs adding the
    // same new paper at once both get the one catalog row. A plain create
    // would fail the second one on the unique index, and a failed statement
    // aborts the whole transaction, so it could not be caught and re-read.
    // Starts with its identifier as its title until the lookup finds it.
    await tx.paper.createMany({
      data: [
        {
          ...where,
          title: id.kind === 'DOI' ? `DOI ${id.value}` : `arXiv:${id.value}`,
        },
      ],
      skipDuplicates: true,
    });
    return tx.paper.findUniqueOrThrow({ where });
  }

  private async find(tx: WorkspaceTx, workspacePaperId: string) {
    const row = await tx.workspacePaper.findFirst({
      where: { id: workspacePaperId },
      include: paperInclude,
      omit: paperOmit,
    });
    if (!row) throw new NotFoundException('Paper not found in this library.');
    return row;
  }

  private async queueLookup(paperId: string): Promise<boolean> {
    try {
      await this.lookupQueue.add(
        PAPER_JOBS.LOOKUP,
        { paperId } satisfies PaperLookupJob,
        {
          // One waiting lookup per paper: BullMQ ignores an id it still
          // holds, and finished jobs are removed (papers.module.ts)
          jobId: `lookup-${paperId}`,
        },
      );
      this.logger.log(`queued lookup for paper ${paperId}`);
      return true;
    } catch (error) {
      // The paper stays PENDING; the sweep queues it again
      this.logger.error(
        `could not queue lookup for ${paperId}: ${String(error)}`,
      );
      return false;
    }
  }

  /** The paper is added either way: a description is a nicety. */
  private async queueDescription(paperId: string): Promise<void> {
    try {
      await this.describing.request(paperId);
    } catch (error) {
      this.logger.error(
        `could not queue the description of ${paperId}: ${String(error)}`,
      );
    }
  }

  /**
   * Queues a run's indexing job, one per run (jobId). If the queue is down
   * the paper shows FAILED with Retry, rather than QUEUED with no job.
   */
  private async queueIndex(job: PaperIndexJob): Promise<boolean> {
    try {
      await this.indexQueue.add(PAPER_JOBS.INDEX, job, {
        jobId: `index-${job.runId}`,
      });
      this.logger.log(
        `queued indexing of ${job.workspacePaperId} in workspace ${job.workspaceId} (run ${job.runId})`,
      );
      return true;
    } catch (error) {
      this.logger.error(
        `could not queue indexing of ${job.workspacePaperId}: ${String(error)}`,
      );
      await this.prisma.forWorkspace(job.workspaceId, job.userId!, (tx) =>
        tx.workspacePaper.updateMany({
          where: { id: job.workspacePaperId, indexRunId: job.runId },
          data: {
            indexStatus: 'FAILED',
            indexFailureReason: 'Indexing could not be started. Press Retry.',
          },
        }),
      );
      return false;
    }
  }
}
