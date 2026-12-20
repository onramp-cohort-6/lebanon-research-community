import { HttpException, Inject, Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, UnrecoverableError } from 'bullmq';
import { Prisma } from '@repo/db';
import { EMBEDDING_MODEL } from '../../ai/ai.constants';
import { AiService } from '../../ai/ai.service';
import { PrismaService } from '../../database/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { normalizeArxivId } from '../paper-identifiers';
import {
  EMBED_GROUP,
  INDEX_PROMPT_VERSION,
  LOOKUP_WAIT_MS,
  LOOKUP_WAITS,
  MAX_PAPER_PDF_BYTES,
  MAX_TITLE_LENGTH,
  PAPER_INDEX_DEAD_QUEUE,
  PAPER_INDEX_QUEUE,
  PAPER_JOBS,
  PAPER_PDF_SOURCE,
} from '../papers.constants';
import { PdfNotFoundError, type PaperPdfSource } from './paper-pdf-source';
import {
  chunkSections,
  toSections,
  type PaperChunkDraft,
  type ReaderSection,
} from './paper-text';
import { MIN_TEXT_CHARS, readPdf, type PdfText } from './pdf-text';

/** One workspace copy of a paper to index, and who the work is done for. */
export interface PaperIndexJob {
  workspaceId: string; // the job sets this scope before it touches data
  workspacePaperId: string;
  userId?: string; // the member who added it or pressed Retry
  runId?: string; // the indexing run (workspace_paper.index_run_id) this job belongs to
  lookupWaits?: number; // times a DOI paper waited for its abstract
}

type IndexSource = 'PDF' | 'ARXIV_PDF' | 'ABSTRACT';

interface Extracted {
  source: IndexSource;
  sections: ReaderSection[];
  title: string | null; // a draft's title read from its PDF
}

/** A failure retrying cannot fix: the paper shows it at once, no retries. */
const permanent = (reason: string) => new UnrecoverableError(reason);

// "10.48550/arXiv.1706.03762" is arXiv's own DOI for 1706.03762
const ARXIV_DOI = /^10\.48550\/arxiv\.(.+)$/i;

/**
 * Indexes a workspace's copy of a paper (task-20, PROJECT_CONTEXT.md 4.6):
 * reads its text, splits it into chunks, embeds them through AiService and
 * stores them on paper_chunk with the workspace. Database work runs in short
 * forWorkspace calls; the download, the PDF and the model call run between
 * them, never inside one (AGENTS.md).
 */
@Injectable()
export class PaperIndexService {
  private readonly logger = new Logger(PaperIndexService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly storage: StorageService,
    @Inject(PAPER_PDF_SOURCE) private readonly pdfSource: PaperPdfSource,
    @InjectQueue(PAPER_INDEX_QUEUE) private readonly indexQueue: Queue,
    @InjectQueue(PAPER_INDEX_DEAD_QUEUE) private readonly deadQueue: Queue,
  ) {}

  /**
   * Runs one indexing job; returns what happened, for the worker's log.
   * `attempt` counts from 1: a later attempt resumes from the chunks the
   * earlier ones stored instead of embedding them (and paying) again.
   */
  async index(job: PaperIndexJob, attempt = 1): Promise<string> {
    const { workspaceId, workspacePaperId } = job;
    const started = Date.now();
    const runId = job.runId ?? null; // null: a job queued before runs existed
    const userId = await this.actorFor(job);
    if (!userId) {
      this.logger.warn(
        `index ${workspacePaperId}: workspace ${workspaceId} has no member to act for`,
      );
      return 'SKIPPED';
    }
    const resume = attempt > 1;
    // Every write names this run: once a Retry starts a new one, an older
    // job changes nothing (review of #49)
    const thisRun = { id: workspacePaperId, indexRunId: runId };

    // 1. Load the copy and mark it INDEXING; a new run starts from nothing
    const row = await this.prisma.forWorkspace(
      workspaceId,
      userId,
      async (tx) => {
        const found = await tx.workspacePaper.findFirst({
          where: thisRun,
          include: { paper: true, pdfFile: true },
          omit: { readerText: true },
        });
        if (!found) return null;
        const waiting =
          found.paper?.lookupStatus === 'PENDING' &&
          !found.pdfFileId &&
          !this.arxivIdOf(found.paper) &&
          (job.lookupWaits ?? 0) < LOOKUP_WAITS;
        if (!waiting) {
          if (!resume) {
            await tx.paperChunk.deleteMany({ where: { workspacePaperId } });
          }
          await tx.workspacePaper.updateMany({
            where: thisRun,
            data: resume
              ? { indexStatus: 'INDEXING', indexFailureReason: null }
              : {
                  indexStatus: 'INDEXING',
                  indexFailureReason: null,
                  indexedChunks: 0,
                  totalChunks: null,
                },
          });
        }
        return { ...found, waiting };
      },
    );
    if (!row) {
      this.logger.log(
        `index ${workspacePaperId}: run ${runId} is not current in workspace ${workspaceId} (removed, or a newer run replaced it)`,
      );
      return 'SKIPPED';
    }

    // 2. A DOI paper's abstract comes from its lookup: wait for it a while
    if (row.waiting) {
      const waits = (job.lookupWaits ?? 0) + 1;
      await this.indexQueue.add(
        PAPER_JOBS.INDEX,
        { ...job, userId, lookupWaits: waits } satisfies PaperIndexJob,
        { delay: LOOKUP_WAIT_MS, jobId: `index-${runId}-wait-${waits}` },
      );
      this.logger.log(
        `index ${workspacePaperId}: waiting for the lookup of its abstract (${waits} of ${LOOKUP_WAITS})`,
      );
      return 'WAITING';
    }

    // 3. Read the text, outside any transaction
    const extracted = await this.extract(row);
    const chunks = chunkSections(extracted.sections);
    if (chunks.length === 0) {
      throw permanent('This paper has no text to index.');
    }
    this.logger.log(
      `index ${workspacePaperId}: ${extracted.source}, ${extracted.sections.length} sections, ${chunks.length} chunks${extracted.title ? `, title "${extracted.title}"` : ''}${resume ? ` (attempt ${attempt}, resuming)` : ''}`,
    );

    // 4. Store the reader's text, the total and a draft's title, and see
    // which chunks an earlier attempt already stored
    const done = await this.prisma.forWorkspace(
      workspaceId,
      userId,
      async (tx) => {
        const stored = await tx.workspacePaper.updateMany({
          where: thisRun,
          data: {
            indexSource: extracted.source,
            readerText: extracted.sections as unknown as Prisma.InputJsonValue,
            totalChunks: chunks.length,
            // Only a draft takes its title from the PDF, and only when it has none
            ...(row.paperId === null && row.title === null && extracted.title
              ? { title: extracted.title.slice(0, MAX_TITLE_LENGTH) }
              : {}),
          },
        });
        if (stored.count === 0) return null; // removed or replaced meanwhile
        if (!resume) return 0;
        // Groups are stored whole, so a sound earlier attempt left a
        // multiple of EMBED_GROUP; anything else starts over
        const existing = await tx.paperChunk.count({
          where: { workspacePaperId },
        });
        if (existing % EMBED_GROUP === 0 && existing <= chunks.length) {
          return existing;
        }
        await tx.paperChunk.deleteMany({ where: { workspacePaperId } });
        return 0;
      },
    );
    if (done === null) return 'SKIPPED';
    if (done > 0) {
      this.logger.log(
        `index ${workspacePaperId}: ${done} of ${chunks.length} chunks already stored, embedding the rest`,
      );
    }

    // 5. Embed in groups (one ai_run row each) and store each group's chunks
    for (let start = done; start < chunks.length; start += EMBED_GROUP) {
      const group = chunks.slice(start, start + EMBED_GROUP);
      const vectors = await this.embed(workspaceId, userId, group);
      const current = await this.prisma.forWorkspace(
        workspaceId,
        userId,
        async (tx) => {
          // The progress update checks the run first: a replaced run stores nothing
          const moved = await tx.workspacePaper.updateMany({
            where: thisRun,
            data: { indexedChunks: start + group.length },
          });
          if (moved.count === 0) return false;
          // Raw SQL is not scoped by forWorkspace: it names the workspace
          // itself, and row-level security checks it again
          await tx.$executeRaw`
            INSERT INTO "public"."paper_chunk"
              ("id", "workspace_id", "workspace_paper_id", "position",
               "section_heading", "first_paragraph_id", "last_paragraph_id",
               "text", "token_count", "embedding", "embedding_model")
            VALUES ${Prisma.join(
              group.map(
                (c, i) => Prisma.sql`(
                  uuidv7(), ${workspaceId}::uuid, ${workspacePaperId}::uuid,
                  ${c.position}, ${c.sectionHeading}, ${c.firstParagraphId},
                  ${c.lastParagraphId}, ${c.text}, ${c.tokenCount},
                  ${`[${vectors[i]!.join(',')}]`}::vector, ${EMBEDDING_MODEL})`,
              ),
            )}`;
          return true;
        },
      );
      if (!current) return 'SKIPPED';
    }

    // 6. Done
    await this.prisma.forWorkspace(workspaceId, userId, (tx) =>
      tx.workspacePaper.updateMany({
        where: thisRun,
        data: { indexStatus: 'INDEXED' },
      }),
    );
    this.logger.log(
      `index ${workspacePaperId}: INDEXED, ${chunks.length} chunks in ${Date.now() - started} ms`,
    );
    return 'INDEXED';
  }

  /**
   * The job's last try failed, or it failed for good: the paper shows the
   * reason, and a job that ran out of tries is kept on the dead-letter queue.
   */
  async fail(job: PaperIndexJob, reason: string, outOfTries: boolean) {
    const userId = await this.actorFor(job);
    if (userId) {
      await this.prisma.forWorkspace(job.workspaceId, userId, (tx) =>
        tx.workspacePaper.updateMany({
          where: { id: job.workspacePaperId, indexRunId: job.runId ?? null },
          data: { indexStatus: 'FAILED', indexFailureReason: reason },
        }),
      );
    }
    if (outOfTries) {
      await this.deadQueue.add(PAPER_JOBS.DEAD, { ...job, reason });
    }
    this.logger.warn(
      `index ${job.workspacePaperId} in workspace ${job.workspaceId}: FAILED (${reason})${outOfTries ? ', moved to the dead-letter queue' : ''}`,
    );
  }

  /**
   * Who the job acts as: the member who added the paper or pressed Retry,
   * while they are still in the club; else (they left, or the job predates
   * jobs naming a member) the club's longest-standing admin, then moderator,
   * so the paper still finishes or shows its failure (review of #49).
   * Membership is public directory information, readable outside a scope
   * like the workspace guard's own lookup (docs/row-level-security.md).
   */
  private async actorFor(job: PaperIndexJob): Promise<string | null> {
    const members = await this.prisma.membership.findMany({
      where: {
        workspaceId: job.workspaceId,
        OR: [
          ...(job.userId ? [{ userId: job.userId }] : []),
          { role: { in: ['ADMIN', 'MODERATOR'] } },
        ],
      },
      orderBy: { joinedAt: 'asc' },
      select: { userId: true, role: true },
    });
    if (job.userId && members.some((m) => m.userId === job.userId)) {
      return job.userId;
    }
    const stand =
      members.find((m) => m.role === 'ADMIN') ??
      members.find((m) => m.role === 'MODERATOR');
    if (stand) {
      this.logger.log(
        `index ${job.workspacePaperId}: ${job.userId ? `${job.userId} is no longer in the club` : 'the job names no member'}, acting as ${stand.role} ${stand.userId}`,
      );
    }
    return stand?.userId ?? null;
  }

  private async extract(row: {
    pdfFile: { objectKey: string } | null;
    paper: {
      title: string;
      abstract: string | null;
      doi: string | null;
      arxivId: string | null;
    } | null;
  }): Promise<Extracted> {
    // A PDF uploaded to the club comes first, then arXiv's, then the abstract
    if (row.pdfFile) {
      const bytes = await this.storage.read(
        row.pdfFile.objectKey,
        MAX_PAPER_PDF_BYTES,
      );
      return this.fromPdf('PDF', bytes);
    }
    const paper = row.paper;
    if (!paper) throw permanent('This draft has no PDF to index.');
    const arxivId = this.arxivIdOf(paper);
    if (arxivId) {
      let bytes: Uint8Array;
      try {
        bytes = await this.pdfSource.arxivPdf(arxivId);
      } catch (error) {
        // A paper arXiv does not have fails now; arXiv being down is retried
        if (error instanceof PdfNotFoundError) throw permanent(error.message);
        throw error;
      }
      return this.fromPdf('ARXIV_PDF', bytes);
    }
    if (!paper.abstract?.trim()) {
      throw permanent(
        'This paper has no abstract and no PDF here, so there is no text to index.',
      );
    }
    return {
      source: 'ABSTRACT',
      title: null,
      sections: [
        {
          number: '',
          heading: 'Abstract',
          isReferences: false,
          // The title goes with the abstract, so a question can match either
          paragraphs: [
            { id: 's0p0', text: `${paper.title}. ${paper.abstract.trim()}` },
          ],
        },
      ],
    };
  }

  private async fromPdf(
    source: IndexSource,
    bytes: Uint8Array,
  ): Promise<Extracted> {
    let pdf: PdfText;
    try {
      pdf = await readPdf(bytes);
    } catch (error) {
      // A broken file stays broken: no retry
      throw permanent(
        error instanceof Error ? error.message : 'Could not read the PDF.',
      );
    }
    const chars = pdf.pages.join('').replace(/\s/g, '').length;
    if (chars < MIN_TEXT_CHARS) {
      throw permanent(
        'No text found in the PDF. A scanned PDF needs text recognition, which CedarScholar does not do yet.',
      );
    }
    return { source, title: pdf.title, sections: toSections(pdf.pages) };
  }

  private async embed(
    workspaceId: string,
    userId: string,
    group: PaperChunkDraft[],
  ): Promise<number[][]> {
    try {
      return await this.ai.embed(
        {
          feature: 'PAPER_INDEX',
          promptVersion: INDEX_PROMPT_VERSION,
          userId,
          workspaceId,
        },
        group.map((c) => c.text),
        'document',
      );
    } catch (error) {
      // The club's monthly AI calls are used up: waiting minutes won't help
      // (decision Q2 B, Dec 20); its message says when they renew
      if (error instanceof HttpException && error.getStatus() === 429) {
        throw permanent(error.message);
      }
      throw error;
    }
  }

  private arxivIdOf(paper: {
    arxivId: string | null;
    doi: string | null;
  }): string | null {
    if (paper.arxivId) return paper.arxivId;
    const fromDoi = paper.doi ? ARXIV_DOI.exec(paper.doi) : null;
    return fromDoi ? normalizeArxivId(fromDoi[1]!) : null;
  }
}
