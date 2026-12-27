import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { AiFeature, AiUsageResponse } from '@repo/contracts';
import type { Prisma } from '@repo/db';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import {
  AI_PROVIDER,
  CHAT_MODEL,
  EMBEDDING_MODEL,
  PRICES_PER_MILLION,
} from './ai.constants';
import {
  ANSWER_CUT_SHORT,
  AiProviderError,
  estimateTokens,
  type AiProvider,
  type AiRunStatusName,
  type ChatRequest,
  type Usage,
} from './ai-provider';

const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0 };

/** Who and what a model call is for: the ai_run row's labels. */
export interface AiCallContext {
  feature: AiFeature;
  promptVersion: string;
  userId?: string | null; // null for scheduled jobs
  workspaceId?: string | null; // set for every call made inside a workspace
}

/**
 * The one way features call a model. Every call, whatever its outcome,
 * writes one ai_run row with counts only: never the prompt or the response
 * (docs/DATABASE_DESIGN.md sections 1 and 2).
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    @Inject(AI_PROVIDER) private readonly provider: AiProvider,
    private readonly prisma: PrismaService,
  ) {}

  /** The model name answers are cached under: the fake never shares Gemini's. */
  get chatModel(): string {
    return this.provider.name === 'fake' ? 'fake' : CHAT_MODEL;
  }

  /** The model name stored with a vector: the fake's never match Gemini's. */
  get embeddingModel(): string {
    return this.provider.name === 'fake' ? 'fake' : EMBEDDING_MODEL;
  }

  /**
   * Pass every text the job has in one call: up to 100 go in each request.
   * Never call this once per chunk in a loop (AGENTS.md, batch to save cost).
   */
  async embed(
    context: AiCallContext,
    texts: string[],
    kind: 'document' | 'query',
  ): Promise<number[][]> {
    requireActingUser(context);
    await this.checkMonthlyLimit(context);
    const startedAt = Date.now();
    try {
      const result = await this.provider.embed(texts, kind);
      await this.record(
        context,
        EMBEDDING_MODEL,
        result.usage,
        startedAt,
        'OK',
      );
      return result.vectors;
    } catch (error) {
      // A failed request is not billed; batches that succeeded before it are
      await this.record(
        context,
        EMBEDDING_MODEL,
        (error instanceof AiProviderError && error.partialUsage) || NO_USAGE,
        startedAt,
        statusOf(error),
      );
      throw error;
    }
  }

  /**
   * Streams an answer piece by piece; the ai_run row is written at the end.
   * `usable`, when given, judges the whole answer: one the caller cannot use
   * is recorded as ERROR (its tokens still billed), so it does not count
   * against the club's quota as a successful call. With `requireComplete`, an
   * answer the model did not finish (token limit, recitation) throws an
   * AiProviderError after the call is recorded as ERROR with its real usage.
   */
  async *streamChat(
    context: AiCallContext,
    request: ChatRequest,
    options: {
      usable?: (answer: string) => boolean;
      requireComplete?: boolean;
    } = {},
  ): AsyncGenerator<string> {
    requireActingUser(context);
    await this.checkMonthlyLimit(context);
    const startedAt = Date.now();
    let usage: Usage | undefined;
    let written = '';
    let status: AiRunStatusName = 'OK';
    try {
      for await (const event of this.provider.streamChat(request)) {
        if (event.type === 'done') {
          usage = event.usage;
          if (options.requireComplete && !event.complete) {
            this.logger.warn(`${context.feature}: the answer was cut short`);
            throw new AiProviderError('ERROR', ANSWER_CUT_SHORT);
          }
        } else {
          written += event.text;
          yield event.text;
        }
      }
    } catch (error) {
      status = statusOf(error);
      throw error;
    } finally {
      if (status === 'OK' && !usage) {
        // The caller stopped reading (the browser closed the stream)
        this.logger.log(`${context.feature}: answer stopped before the end`);
      }
      if (status === 'OK' && usage && options.usable?.(written) === false) {
        this.logger.warn(`${context.feature}: the answer was not usable`);
        status = 'ERROR';
      }
      // No usage from the provider: a request refused before any text is not
      // billed; once text has streamed (or the reader left early), estimate
      const rejectedAtStart = status !== 'OK' && written === '';
      await this.record(
        context,
        CHAT_MODEL,
        usage ??
          (rejectedAtStart
            ? NO_USAGE
            : {
                inputTokens: estimateTokens(
                  request.system + request.messages.map((m) => m.text).join(''),
                ),
                outputTokens: estimateTokens(written),
              }),
        startedAt,
        status,
      );
    }
  }

  /**
   * A workspace's model calls this calendar month (UTC) against its quota,
   * Workspace.aiMonthlyLimit. Only successful calls count, as for the hourly
   * limit (task-28); a refused call writes no ai_run row. Calls made outside
   * a workspace (scheduled jobs) have no monthly quota. The count runs in its
   * own short workspace scope, so row-level security shows it the club's rows.
   */
  private async checkMonthlyLimit(context: AiCallContext) {
    const workspaceId = context.workspaceId;
    if (!workspaceId) return;
    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { aiMonthlyLimit: true },
    });
    if (!workspace) return; // gone: the call fails or records without it
    const month = currentMonth();
    const { member, used } = await this.prisma.forWorkspace(
      workspaceId,
      context.userId as string, // requireActingUser ran first
      async (tx) => ({
        // Checked with every call, not only when the request came in: a job
        // or a retry that runs after the person left the club must not call
        // the model with the club's data (row-level security would also hide
        // the club's usage from them, so the quota would read zero)
        member: await tx.membership.count({
          where: { userId: context.userId as string },
        }),
        used: await tx.aiRun.count({
          where: { workspaceId, status: 'OK', createdAt: { gte: month.start } },
        }),
      }),
    );
    if (member === 0) {
      this.logger.warn(
        `${context.feature}: user ${context.userId} is no longer in workspace ${workspaceId}`,
      );
      throw new ForbiddenException('You are no longer a member of this club.');
    }
    if (used >= workspace.aiMonthlyLimit) {
      this.logger.warn(
        `${context.feature}: workspace ${workspaceId} reached its monthly AI limit (${used}/${workspace.aiMonthlyLimit})`,
      );
      throw new HttpException(
        `This workspace used its ${workspace.aiMonthlyLimit} AI calls for this month. They renew on ${month.end.toISOString().slice(0, 10)}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /**
   * What the quota has counted this month, per feature, the most used first:
   * the same successful calls checkMonthlyLimit counts.
   */
  async usage({
    workspaceId,
    userId,
  }: WorkspaceScope): Promise<AiUsageResponse> {
    const month = currentMonth();
    const { workspace, rows } = await this.prisma.forWorkspace(
      workspaceId,
      userId,
      async (tx) => ({
        workspace: await tx.workspace.findFirst({
          select: { aiMonthlyLimit: true },
        }),
        rows: await tx.aiRun.groupBy({
          by: ['feature'],
          where: { workspaceId, status: 'OK', createdAt: { gte: month.start } },
          _count: { _all: true },
        }),
      }),
    );
    // Deleted between the guard's check and this read
    if (!workspace) throw new NotFoundException('Workspace not found.');
    const byFeature = rows
      .map((row) => ({
        feature: row.feature as AiFeature, // ai_run_feature_check
        count: row._count._all,
      }))
      .sort((a, b) => b.count - a.count);
    return {
      periodStart: month.start.toISOString(),
      periodEnd: month.end.toISOString(),
      used: byFeature.reduce((sum, f) => sum + f.count, 0),
      limit: workspace.aiMonthlyLimit,
      byFeature,
    };
  }

  private async record(
    context: AiCallContext,
    model: string,
    usage: Usage,
    startedAt: number,
    status: AiRunStatusName,
  ) {
    const latencyMs = Date.now() - startedAt;
    // The fake provider spends nothing: its rows say so and cost zero
    const fake = this.provider.name === 'fake';
    const label = fake ? `fake:${model}` : model;
    const costMicros = fake ? 0n : costInMicros(model, usage);
    this.logger.log(
      `${context.feature} ${label} ${status}: ${usage.inputTokens} in, ${usage.outputTokens} out, ${costMicros} micro-USD, ${latencyMs} ms (${this.provider.name})`,
    );
    const row = {
      feature: context.feature,
      promptVersion: context.promptVersion,
      userId: context.userId ?? null,
      workspaceId: context.workspaceId ?? null,
      model: label,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costMicros,
      latencyMs,
      status,
    };
    try {
      try {
        await this.write(row);
      } catch (error) {
        // The user or workspace was deleted while the call ran, or the user
        // is no longer a member (row-level security then refuses the row):
        // keep the cost, attributed to whatever is left
        const [user, workspace] = await Promise.all([
          row.userId
            ? this.prisma.user.findFirst({
                where: { id: row.userId },
                select: { id: true },
              })
            : null,
          row.workspaceId
            ? this.prisma.workspace.findFirst({
                where: { id: row.workspaceId },
                select: { id: true },
              })
            : null,
        ]);
        const userGone = Boolean(row.userId) && !user;
        const workspaceGone = Boolean(row.workspaceId) && !workspace;
        // Both still exist, but the user left the club meanwhile
        const leftClub =
          !userGone &&
          !workspaceGone &&
          Boolean(row.workspaceId) &&
          String((error as Error)?.message).includes('row-level security');
        if (!userGone && !workspaceGone && !leftClub) throw error;
        this.logger.warn(
          leftClub
            ? `${context.feature}: user ${row.userId} left workspace ${row.workspaceId} during the call, ai_run kept without the workspace`
            : `${context.feature}: ${userGone ? 'user ' : ''}${workspaceGone ? 'workspace ' : ''}gone during the call, ai_run kept without it${userGone && row.workspaceId ? ` (workspace ${row.workspaceId} dropped too: no member is left to act for it)` : ''}`,
        );
        try {
          // Without a user, or once they left, there is no member to act for
          // the workspace, so the row is recorded without it; a user who
          // still exists keeps the row
          await this.write({
            ...row,
            userId: userGone ? null : row.userId,
            workspaceId: null,
          });
        } catch (retryError) {
          // The other one went too, between the check and this insert: keep
          // the cost unattributed rather than lose it (one last try)
          if ((retryError as { code?: string }).code !== 'P2003') {
            throw retryError;
          }
          await this.write({ ...row, userId: null, workspaceId: null });
        }
      }
    } catch (error) {
      // Metering must never break the answer the user is waiting for
      this.logger.error(
        `Could not write the ai_run row for ${context.feature}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Writes one row in the scope row-level security needs to accept it back
   * (INSERT ... RETURNING is checked against the SELECT policy): a club's row
   * as the member who acted, a user's own row with the user set, and a system
   * call's row, with neither, as it is.
   */
  private write(row: AiRunRow) {
    const { workspaceId, userId } = row;
    if (workspaceId && userId) {
      return this.prisma.forWorkspace(workspaceId, userId, (tx) =>
        tx.aiRun.create({ data: row }),
      );
    }
    if (userId) {
      return this.prisma.forUser(userId, (tx) =>
        tx.aiRun.create({ data: row }),
      );
    }
    return this.prisma.aiRun.create({ data: row });
  }
}

type AiRunRow = Prisma.AiRunUncheckedCreateInput;

/**
 * A call inside a workspace acts for a member: row-level security shows the
 * club's ai_run rows only to one (task-26). Checked before anything else.
 */
function requireActingUser(context: AiCallContext) {
  if (context.workspaceId && !context.userId) {
    throw new Error(
      'An AI call inside a workspace needs the user it acts for (task-26).',
    );
  }
}

/** The calendar month (UTC) the quota counts in; `end` is when it renews. */
function currentMonth(): { start: Date; end: Date } {
  const now = new Date();
  const first = (month: number) =>
    new Date(Date.UTC(now.getUTCFullYear(), month, 1));
  return { start: first(now.getUTCMonth()), end: first(now.getUTCMonth() + 1) };
}

/** Cost in millionths of a dollar; zero on the fake provider's models too. */
export function costInMicros(model: string, usage: Usage): bigint {
  const price = PRICES_PER_MILLION[model];
  if (!price) return 0n;
  // tokens x USD per million tokens = micro-USD
  return BigInt(
    Math.round(
      usage.inputTokens * price.input + usage.outputTokens * price.output,
    ),
  );
}

function statusOf(error: unknown): AiRunStatusName {
  return error instanceof AiProviderError ? error.status : 'ERROR';
}
