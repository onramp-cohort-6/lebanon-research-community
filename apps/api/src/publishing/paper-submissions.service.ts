import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import type {
  PaperSubmissionListResponse,
  PaperSubmissionResponse,
  ResearcherPaperListResponse,
} from '@repo/contracts';
import type { Prisma } from '@repo/db';
import { CatalogService } from '../catalog/catalog.service';
import { decodeCursor, encodeCursor } from '../connections/connections.service';
import { PrismaService } from '../database/prisma.service';
import type { WorkspaceTx } from '../database/workspace-scope';
import { PaperDescribeService } from '../papers/describe/paper-describe.service';
import { parsePaperIdentifier } from '../papers/paper-identifiers';
import { PapersService } from '../papers/papers.service';
import { matchAuthor } from './author-match';
import {
  PAPER_SUBMISSION_JOBS,
  PAPER_SUBMISSION_QUEUE,
  STUCK_SUBMISSION_AFTER_MS,
  SUBMISSION_SWEEP_BATCH,
} from './publishing.constants';

const PAGE_SIZE = 20;

/** The check runs as the submitter, so row-level security still applies. */
export interface PaperCheckJob {
  submissionId: string;
  submitterId: string;
}

const submissionSelect = {
  id: true,
  status: true,
  refusalReason: true,
  createdAt: true,
  paper: { select: { id: true, title: true } },
} satisfies Prisma.PaperSubmissionSelect;

const toResponse = (
  row: Prisma.PaperSubmissionGetPayload<{ select: typeof submissionSelect }>,
): PaperSubmissionResponse => ({
  ...row,
  status: row.status as PaperSubmissionResponse['status'], // paper_submission_status_check
  createdAt: row.createdAt.toISOString(),
});

/** What the check found; app.finish_paper_check() writes it. */
type Finding =
  | { result: 'SAME'; position: number }
  | { result: 'UNCLEAR'; position: number | null }
  | { result: 'REFUSED'; reason: string };

/** Papers people add to their own profile (task-115, DATABASE_DESIGN.md §12). */
@Injectable()
export class PaperSubmissionsService {
  private readonly logger = new Logger(PaperSubmissionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly papers: PapersService,
    private readonly describing: PaperDescribeService,
    private readonly catalog: CatalogService,
    @InjectQueue(PAPER_SUBMISSION_QUEUE) private readonly queue: Queue,
  ) {}

  async create(
    userId: string,
    identifier: string,
  ): Promise<PaperSubmissionResponse> {
    const id = parsePaperIdentifier(identifier);
    if (!id) {
      throw new BadRequestException(
        'That is not a DOI or an arXiv ID. They look like 10.1145/3292500.3330701 and 2401.01234.',
      );
    }
    let row: Prisma.PaperSubmissionGetPayload<{
      select: typeof submissionSelect;
    }>;
    try {
      row = await this.prisma.forUser(userId, async (tx) => {
        const user = await tx.user.findUniqueOrThrow({
          where: { id: userId },
          select: { onboardedAt: true },
        });
        if (!user.onboardedAt) {
          throw new ForbiddenException('Finish your profile first.');
        }
        // A paper already in the catalog is linked, not added twice
        const paper = await this.papers.catalogEntry(
          tx as unknown as WorkspaceTx, // the same client: `paper` has no scope
          id,
        );
        await tx.paperSubmission.deleteMany({
          where: { submitterId: userId, paperId: paper.id, status: 'REFUSED' },
        });
        return tx.paperSubmission.create({
          data: { submitterId: userId, paperId: paper.id, kind: 'IDENTIFIER' },
          select: submissionSelect,
        });
      });
    } catch (error) {
      // paper_submission_live_key
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('You already added this paper.');
      }
      throw error;
    }
    this.logger.log(`submission ${row.id} of paper ${row.paper.id}`);
    await this.queueCheck({ submissionId: row.id, submitterId: userId });
    return toResponse(row);
  }

  /** The ones not on the profile, for the person who sent them. */
  async listMine(userId: string): Promise<PaperSubmissionListResponse> {
    const rows = await this.prisma.forUser(userId, (tx) =>
      tx.paperSubmission.findMany({
        where: { submitterId: userId, status: { not: 'ACCEPTED' } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 50,
        select: submissionSelect,
      }),
    );
    return { submissions: rows.map(toResponse) };
  }

  /** Takes back one that is not accepted; a person reviewing it gets a 404. */
  async remove(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.forUser(userId, (tx) =>
      tx.paperSubmission.deleteMany({
        where: { id, submitterId: userId, status: { not: 'ACCEPTED' } },
      }),
    );
    if (count === 0) throw new NotFoundException('Submission not found.');
  }

  /** The papers on a profile, last added first. */
  async listOf(
    viewerId: string,
    userId: string,
    cursor?: string,
  ): Promise<ResearcherPaperListResponse> {
    const person = await this.prisma.user.findFirst({
      where: { id: userId, onboardedAt: { not: null } },
      select: { id: true },
    });
    if (!person) throw new NotFoundException('Researcher not found');
    const after = decodeCursor(cursor);
    const rows = await this.prisma.paperAuthorship.findMany({
      where: {
        userId,
        ...(after && {
          OR: [
            { createdAt: { lt: after.at } },
            { createdAt: after.at, paperId: { lt: after.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { paperId: 'desc' }],
      take: PAGE_SIZE + 1,
      select: { paperId: true, createdAt: true },
    });
    const page = rows.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    const ids = page.map((row) => row.paperId);
    return {
      papers: await this.catalog.cards(viewerId, ids),
      total: await this.prisma.paperAuthorship.count({ where: { userId } }),
      nextCursor:
        last && rows.length > PAGE_SIZE
          ? encodeCursor({ at: last.createdAt, id: last.paperId })
          : null,
    };
  }

  /** Takes a paper off the caller's own profile. The paper itself stays. */
  async removeAuthorship(userId: string, paperId: string): Promise<void> {
    const { count } = await this.prisma.forUser(userId, async (tx) => {
      // With its request, so the person can add the paper again
      await tx.paperSubmission.deleteMany({
        where: { submitterId: userId, paperId, status: 'ACCEPTED' },
      });
      return tx.paperAuthorship.deleteMany({ where: { userId, paperId } });
    });
    if (count === 0) {
      throw new NotFoundException('This paper is not on your profile.');
    }
  }

  /**
   * The background check: looks the paper up, then compares the names. A
   * service that does not answer is thrown, so the job retries; the last
   * attempt asks the person to send it again.
   */
  async check(job: PaperCheckJob, lastAttempt: boolean): Promise<string> {
    const waiting = await this.prisma.forUser(job.submitterId, (tx) =>
      tx.paperSubmission.findFirst({
        where: { id: job.submissionId, status: 'CHECKING' },
        select: { paperId: true, submitter: { select: { name: true } } },
      }),
    );
    if (!waiting) return 'SKIPPED'; // taken back, or already checked
    const { paperId } = waiting;
    await this.papers.lookup(paperId, lastAttempt);
    let typeKnown = true;
    try {
      await this.papers.fillType(paperId);
    } catch (error) {
      if (!lastAttempt) throw error;
      typeKnown = false; // it may be a dataset: do not accept it
      this.logger.warn(`no type for paper ${paperId}: ${String(error)}`);
    }
    const paper = await this.prisma.paper.findUniqueOrThrow({
      where: { id: paperId },
      select: {
        doi: true,
        lookupStatus: true,
        type: true,
        authors: {
          select: { position: true, name: true },
          orderBy: { position: 'asc' },
        },
      },
    });
    const finding = findingFor(
      typeKnown ? paper : { ...paper, lookupStatus: 'FAILED' },
      waiting.submitter.name,
    );
    // Its topics and takeaway, as for a paper a club adds. Before the result is
    // written: a job that fails here is retried, one already finished is not
    if (paper.lookupStatus === 'FOUND' && paper.type !== 'OTHER') {
      await this.describing.request(paperId);
    }
    const [{ status }] = await this.prisma.forUser(
      job.submitterId,
      (tx) => tx.$queryRaw<[{ status: string | null }]>`
        SELECT app.finish_paper_check(
          ${job.submissionId}::uuid, ${finding.result}::text,
          ${'position' in finding ? finding.position : null}::int,
          ${'reason' in finding ? finding.reason : null}::text) AS status`,
    );
    return status ?? 'SKIPPED';
  }

  /** Queues again the checks Redis or a crash lost. */
  async requeueStuck(): Promise<number> {
    const before = new Date(Date.now() - STUCK_SUBMISSION_AFTER_MS);
    const stuck = await this.prisma.$queryRaw<
      { id: string; submitter_id: string }[]
    >`SELECT id, submitter_id FROM app.stuck_paper_submissions(${before}::timestamptz, ${SUBMISSION_SWEEP_BATCH}::int)`;
    for (const row of stuck) {
      await this.queueCheck({
        submissionId: row.id,
        submitterId: row.submitter_id,
      });
    }
    return stuck.length;
  }

  private async queueCheck(job: PaperCheckJob): Promise<void> {
    try {
      await this.queue.add(PAPER_SUBMISSION_JOBS.CHECK, job, {
        jobId: `check-${job.submissionId}`,
      });
    } catch (error) {
      // It stays CHECKING; the sweep queues it again
      this.logger.error(
        `could not queue the check of ${job.submissionId}: ${String(error)}`,
      );
    }
  }
}

function findingFor(
  paper: {
    doi: string | null;
    lookupStatus: string;
    type: string | null;
    authors: { position: number; name: string }[];
  },
  personName: string,
): Finding {
  const source = paper.doi ? 'Crossref' : 'arXiv';
  if (paper.lookupStatus === 'NOT_FOUND') {
    return {
      result: 'REFUSED',
      reason: paper.doi
        ? 'Crossref, where we look papers up, does not have this DOI. Check it for a typing mistake. DOIs from Zenodo and other repositories do not work yet.'
        : 'arXiv has no paper with this ID. Check it for a typing mistake.',
    };
  }
  if (paper.lookupStatus !== 'FOUND') {
    return {
      result: 'REFUSED',
      reason: `${source} did not answer. Send the paper again in a few minutes.`,
    };
  }
  if (paper.type === 'OTHER') {
    return {
      result: 'REFUSED',
      reason:
        'This DOI is not a paper. It belongs to something else, such as a dataset or a whole journal.',
    };
  }
  const match = matchAuthor(personName, paper.authors);
  return { result: match.kind, position: match.position } as Finding;
}
