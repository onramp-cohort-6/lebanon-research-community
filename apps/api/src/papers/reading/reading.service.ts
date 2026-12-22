import {
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type {
  AiMode,
  PaperSummaryResponse,
  ReadingPointEvent,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import { CHAT_MODEL } from '../../ai/ai.constants';
import { AiService } from '../../ai/ai.service';
import { AiProviderError } from '../../ai/ai-provider';
import type { WorkspaceScope } from '../../auth/guards/workspace.guard';
import { PrismaService } from '../../database/prisma.service';
import type { ReaderSection } from '../indexing/paper-text';
import { EventQueue } from './event-queue';
import {
  LineSplitter,
  paragraphIndex,
  parseLine,
  toBlocks,
  toPoint,
} from './reading-parse';
import { READING_PROMPT_VERSION, buildReadingPrompt } from './reading-prompts';

/** What the stream of a generating request carries (task-22). */
export type ReadingEvent =
  | ({ type: 'point' } & ReadingPointEvent)
  | { type: 'done'; summary: PaperSummaryResponse }
  | { type: 'error'; message: string };

export type ReadingOutcome =
  | { kind: 'ready'; summary: PaperSummaryResponse }
  | { kind: 'wait'; summary: PaperSummaryResponse }
  | { kind: 'generating'; events: AsyncIterable<ReadingEvent> };

/** Times in milliseconds; a property of the service so a test can shorten them. */
export interface ReadingTiming {
  pollMs: number; // how often a waiting request looks at the row
  waitMs: number; // how long it waits for another request's answer
  touchMs: number; // how often a running generation shows it is alive
  staleSeconds: number; // a GENERATING row untouched this long is a crashed run
}

const STILL_PREPARING =
  'The answer is still being prepared. Try again in a moment.';
const GENERIC_FAILURE =
  'The answer could not be generated this time. Try again in a moment.';
const NO_POINTS =
  'The model gave no usable answer for this paper. Try again in a moment.';
const NOT_SAVED =
  'The answer could not be saved. Open this mode again to see it.';

type SummaryRow = {
  status: string;
  blocks: Prisma.JsonValue;
  updatedAt: Date;
};

const toSummary = (
  mode: AiMode,
  row: SummaryRow,
  cached: boolean,
): PaperSummaryResponse => ({
  mode,
  cached,
  generatedAt: row.updatedAt.toISOString(),
  blocks: row.blocks as unknown as PaperSummaryResponse['blocks'], // written by this service
});

/**
 * The AI reading modes of a club's paper (task-22). One row per paper, mode,
 * prompt version and model is both the cache and the lock: the request that
 * claims it generates, the others wait for its result, so ten members opening
 * a new paper cost one model call. A generation runs on its own, whether or
 * not the browser keeps reading, so the row is never left GENERATING.
 */
@Injectable()
export class ReadingService {
  private readonly logger = new Logger(ReadingService.name);

  readonly timing: ReadingTiming = {
    pollMs: 1_000,
    waitMs: 90_000,
    touchMs: 15_000,
    staleSeconds: 120,
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  /**
   * `generate` is true only for the reader's own stream (EventSource asks for
   * text/event-stream). Any other request, such as a link followed from
   * another site or the browser asking why a stream failed, only reads the
   * cache and never starts a model call.
   */
  async read(
    scope: WorkspaceScope,
    paperId: string,
    mode: AiMode,
    { generate }: { generate: boolean },
  ): Promise<ReadingOutcome> {
    const promptVersion = READING_PROMPT_VERSION[mode];
    const key = { paperId, mode, promptVersion };

    const { paper, cached } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const found = await tx.workspacePaper.findFirst({
          where: { id: paperId },
          select: {
            title: true,
            indexStatus: true,
            readerText: true,
            paper: { select: { title: true } },
          },
        });
        if (!found) throw new NotFoundException('Paper not found.');
        const sections = (found.readerText as ReaderSection[] | null) ?? [];
        if (found.indexStatus !== 'INDEXED' || sections.length === 0) {
          throw new ConflictException(
            'This paper is still being read. Try again in a minute.',
          );
        }
        return {
          paper: {
            title: found.paper?.title ?? found.title ?? 'Untitled',
            sections,
          },
          cached: await tx.paperSummary.findFirst({
            where: {
              workspacePaperId: paperId,
              mode,
              promptVersion,
              model: CHAT_MODEL,
            },
            select: {
              status: true,
              blocks: true,
              updatedAt: true,
              failureReason: true,
            },
          }),
        };
      },
    );

    if (cached?.status === 'READY') {
      return { kind: 'ready', summary: toSummary(mode, cached, true) };
    }
    if (!generate) {
      throw new ServiceUnavailableException(
        cached?.status === 'GENERATING'
          ? STILL_PREPARING
          : (cached?.failureReason ?? GENERIC_FAILURE),
      );
    }

    let claimed = await this.claim(scope, key);
    if (!claimed) {
      const waited = await this.waitForOther(scope, key);
      if (waited.summary) return { kind: 'wait', summary: waited.summary };
      // The other request failed: one more try to take over
      claimed = await this.claim(scope, key);
      if (!claimed) throw new ServiceUnavailableException(STILL_PREPARING);
    }

    this.logger.log(
      `reading ${mode} of paper ${paperId} generating (workspace ${scope.workspaceId})`,
    );
    const queue = new EventQueue<ReadingEvent>();
    // Detached on purpose: it finishes and saves even if nobody reads the queue
    void this.generate(scope, claimed, mode, paper, queue);
    return { kind: 'generating', events: queue };
  }

  /**
   * Takes the row for this request, in one statement each (raw SQL: it names
   * the workspace itself, and row-level security checks it again). A new row
   * is inserted; an existing one is taken over only when it FAILED or its run
   * crashed (GENERATING and not touched for a while). Null: someone else has it.
   *
   * The returned id is the claim: a takeover gives the row a new id (nothing
   * points at it), so a run that was only slow, not dead, finds no row when it
   * wakes up and cannot touch, save or fail its successor's claim.
   */
  private async claim(
    scope: WorkspaceScope,
    key: { paperId: string; mode: AiMode; promptVersion: string },
  ): Promise<string | null> {
    const { workspaceId } = scope;
    return this.prisma.forWorkspace(workspaceId, scope.userId, async (tx) => {
      const inserted = await tx.$queryRaw<{ id: string }[]>`
        INSERT INTO "public"."paper_summary"
          ("id", "workspace_id", "workspace_paper_id", "mode",
           "prompt_version", "model", "status", "updated_at")
        VALUES (uuidv7(), ${workspaceId}::uuid, ${key.paperId}::uuid,
          ${key.mode}, ${key.promptVersion}, ${CHAT_MODEL}, 'GENERATING', now())
        ON CONFLICT ("workspace_paper_id", "mode", "prompt_version", "model")
        DO NOTHING
        RETURNING "id"`;
      if (inserted[0]) return inserted[0].id;
      const taken = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "public"."paper_summary"
        SET "id" = uuidv7(), "status" = 'GENERATING', "failure_reason" = NULL,
          "updated_at" = now()
        WHERE "workspace_id" = ${workspaceId}::uuid
          AND "workspace_paper_id" = ${key.paperId}::uuid
          AND "mode" = ${key.mode}
          AND "prompt_version" = ${key.promptVersion}
          AND "model" = ${CHAT_MODEL}
          AND ("status" = 'FAILED'
            OR ("status" = 'GENERATING'
              AND "updated_at" < now() - ${this.timing.staleSeconds}::double precision * interval '1 second'))
        RETURNING "id"`;
      return taken[0]?.id ?? null;
    });
  }

  /**
   * Looks at the row every second until it is READY (its summary), FAILED
   * (null: the caller may take over) or the wait runs out (503).
   */
  private async waitForOther(
    scope: WorkspaceScope,
    key: { paperId: string; mode: AiMode; promptVersion: string },
  ): Promise<{ summary: PaperSummaryResponse | null }> {
    const deadline = Date.now() + this.timing.waitMs;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, this.timing.pollMs));
      const row = await this.prisma.forWorkspace(
        scope.workspaceId,
        scope.userId,
        (tx) =>
          tx.paperSummary.findFirst({
            where: {
              workspacePaperId: key.paperId,
              mode: key.mode,
              promptVersion: key.promptVersion,
              model: CHAT_MODEL,
            },
            select: { status: true, blocks: true, updatedAt: true },
          }),
      );
      if (!row) throw new NotFoundException('Paper not found.'); // deleted meanwhile
      if (row.status === 'READY') {
        return { summary: toSummary(key.mode, row, true) };
      }
      if (row.status === 'FAILED') return { summary: null };
    }
    throw new ServiceUnavailableException(STILL_PREPARING);
  }

  /** Runs the model, streams points into the queue and saves the outcome. */
  private async generate(
    scope: WorkspaceScope,
    summaryId: string,
    mode: AiMode,
    paper: { title: string; sections: ReaderSection[] },
    queue: EventQueue<ReadingEvent>,
  ): Promise<void> {
    const touch = setInterval(() => {
      this.touch(scope, summaryId).catch((error: unknown) =>
        this.logger.warn(
          `could not touch summary ${summaryId}: ${errorText(error)}`,
        ),
      );
    }, this.timing.touchMs);
    try {
      const paragraphs = paragraphIndex(paper.sections);
      const points: { heading: string; point: ReadingPointEvent['point'] }[] =
        [];
      const take = (line: string) => {
        const raw = parseLine(line);
        const checked = raw && toPoint(raw, paragraphs, mode);
        if (!checked) return;
        points.push(checked);
        queue.push({ type: 'point', ...checked });
      };

      // Whether a whole answer holds a point; one that does not is metered
      // as a failed call (AiService) and asked for once more
      const usable = (answer: string) => {
        const lines = new LineSplitter();
        return [...lines.push(answer), ...lines.flush()].some((line) => {
          const raw = parseLine(line);
          return Boolean(raw && toPoint(raw, paragraphs, mode));
        });
      };
      const request = buildReadingPrompt(mode, paper);
      for (let attempt = 1; attempt <= 2 && points.length === 0; attempt++) {
        if (attempt > 1) {
          this.logger.warn(
            `reading ${mode} for summary ${summaryId}: no usable point, asking once more`,
          );
        }
        const splitter = new LineSplitter();
        const stream = this.ai.streamChat(
          {
            feature: 'PAPER_SUMMARY',
            promptVersion: READING_PROMPT_VERSION[mode],
            userId: scope.userId,
            workspaceId: scope.workspaceId,
          },
          request,
          { usable },
        );
        for await (const chunk of stream) {
          for (const line of splitter.push(chunk)) take(line);
        }
        for (const line of splitter.flush()) take(line);
      }

      if (points.length === 0) {
        await this.fail(scope, summaryId, NO_POINTS, queue);
        return;
      }
      const blocks = toBlocks(mode, points);
      const saved = await this.prisma.forWorkspace(
        scope.workspaceId,
        scope.userId,
        (tx) =>
          tx.paperSummary.updateMany({
            where: { id: summaryId, status: 'GENERATING' },
            data: {
              status: 'READY',
              blocks: blocks as unknown as Prisma.InputJsonValue,
              failureReason: null,
            },
          }),
      );
      if (saved.count === 0) {
        // Taken over by another run, or the paper was removed meanwhile: the
        // answer is in no cache, so it must not look finished
        this.logger.warn(
          `summary ${summaryId} is gone; the answer was not saved`,
        );
        queue.push({ type: 'error', message: NOT_SAVED });
        return;
      }
      this.logger.log(
        `reading ${mode} saved for summary ${summaryId}: ${points.length} points`,
      );
      queue.push({
        type: 'done',
        summary: {
          mode,
          cached: false,
          generatedAt: new Date().toISOString(),
          blocks,
        },
      });
    } catch (error) {
      // A monthly quota refusal is an HttpException whose message may be shown
      const message =
        error instanceof HttpException && error.getStatus() === 429
          ? error.message
          : GENERIC_FAILURE;
      this.logger.warn(
        `reading ${mode} failed for summary ${summaryId}: ${errorText(error)}`,
      );
      await this.fail(scope, summaryId, message, queue);
    } finally {
      clearInterval(touch);
      queue.end();
    }
  }

  private async fail(
    scope: WorkspaceScope,
    summaryId: string,
    message: string,
    queue: EventQueue<ReadingEvent>,
  ): Promise<void> {
    try {
      await this.prisma.forWorkspace(scope.workspaceId, scope.userId, (tx) =>
        tx.paperSummary.updateMany({
          where: { id: summaryId, status: 'GENERATING' },
          data: { status: 'FAILED', failureReason: message },
        }),
      );
    } catch (error) {
      // The row stays GENERATING; the stale rule frees it after a while
      this.logger.error(
        `could not mark summary ${summaryId} failed: ${errorText(error)}`,
      );
    }
    queue.push({ type: 'error', message });
  }

  private async touch(scope: WorkspaceScope, summaryId: string) {
    await this.prisma.forWorkspace(scope.workspaceId, scope.userId, (tx) =>
      tx.paperSummary.updateMany({
        where: { id: summaryId, status: 'GENERATING' },
        data: { updatedAt: new Date() },
      }),
    );
  }
}

/**
 * The reason for the log: never the paper or the model's text. A Prisma error
 * message can quote the query's data, so only its name and code are kept.
 */
function errorText(error: unknown): string {
  if (error instanceof HttpException || error instanceof AiProviderError) {
    return error.message;
  }
  const code = (error as { code?: string } | null)?.code;
  return error instanceof Error
    ? `${error.name}${code ? ` ${code}` : ''}`
    : 'unknown error';
}
