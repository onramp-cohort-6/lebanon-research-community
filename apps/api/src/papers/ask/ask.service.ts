import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  AskChatEvent,
  AskPaperRequest,
  AskPaperResponse,
  AskPointEvent,
  SummaryPoint,
} from '@repo/contracts';
import { Prisma } from '@repo/db';
import { EMBEDDING_MODEL } from '../../ai/ai.constants';
import { AiService, type AiCallContext } from '../../ai/ai.service';
import {
  QuestionLimitService,
  type QuestionPlace,
} from '../../ai/question-limit.service';
import type { WorkspaceScope } from '../../auth/guards/workspace.guard';
import { PrismaService } from '../../database/prisma.service';
import type { WorkspaceTx } from '../../database/workspace-scope';
import type { ReaderSection } from '../indexing/paper-text';
import { EventQueue } from '../reading/event-queue';
import { LineSplitter, paragraphIndex } from '../reading/reading-parse';
import { errorText, failureMessage } from '../reading/stream-errors';
import {
  chatTitle,
  historyMessages,
  planMemory,
  previousQuestion,
  type StoredMessage,
} from './ask-memory';
import {
  paragraphOrder,
  toAskPoint,
  type AskPoint,
  type Passage,
} from './ask-parse';
import { buildAskPrompt, buildMemoryPrompt } from './ask-prompts';
import {
  ASK_MIN_SIMILARITY,
  ASK_PASSAGE_LIMIT,
  ASK_PROMPT_VERSION,
  ASK_TURN_STALE_MS,
  MEMORY_PROMPT_VERSION,
  NOT_COVERED_TEXT,
  NO_POINTS,
} from './ask.constants';

/** What the ask stream carries (task-27). */
export type AskEvent =
  | ({ type: 'chat' } & AskChatEvent)
  | ({ type: 'point' } & AskPointEvent)
  | ({ type: 'done' } & AskPaperResponse)
  | { type: 'error'; message: string };

interface Turn {
  scope: WorkspaceScope;
  paperId: string;
  chatId: string;
  question: string;
  memory: string | null;
  window: StoredMessage[];
  sections: ReaderSection[];
  place: QuestionPlace; // given back if the answer fails (task-28)
}

/**
 * Ask this paper (task-27): the question and the one before it are embedded,
 * the closest chunks of this paper in this workspace are found by an exact
 * search, and the model answers from them with citations. Every question and
 * answer is saved in the member's chat; a follow-up gets the recent messages
 * and a rolling summary of the older ones. The answer runs on its own, whether
 * or not the browser keeps reading, so it is always saved.
 */
@Injectable()
export class AskService {
  private readonly logger = new Logger(AskService.name);
  /** Chats whose summary this process is writing: one at a time per chat. */
  private readonly remembering = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly questions: QuestionLimitService,
  ) {}

  /**
   * Everything up to the stream (the hourly limit, the paper, the chat, saving
   * the question) runs here, so a member with no questions left, a missing
   * paper, a missing chat and a paper not read yet are ordinary JSON errors.
   * After it the answer is a stream of events.
   */
  async ask(
    scope: WorkspaceScope,
    paperId: string,
    body: AskPaperRequest,
  ): Promise<AsyncIterable<AskEvent>> {
    const place = await this.questions.take(scope);
    let started: { title: string; turn: Turn };
    try {
      started = await this.start(scope, paperId, body, place);
    } catch (error) {
      // Refused before the AI was asked: it does not count
      await this.questions.giveBack(scope, place.id);
      throw error;
    }

    const { title, turn } = started;
    const queue = new EventQueue<AskEvent>();
    queue.push({ type: 'chat', chatId: turn.chatId, title });
    // Detached on purpose: it finishes and saves even if nobody reads the queue
    void this.answer(turn, queue);
    return queue;
  }

  /** Checks the paper and the chat, and saves the question. */
  private start(
    scope: WorkspaceScope,
    paperId: string,
    { question, chatId }: AskPaperRequest,
    place: QuestionPlace,
  ): Promise<{ title: string; turn: Turn }> {
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const paper = await tx.workspacePaper.findFirst({
          where: { id: paperId },
          select: { indexStatus: true, readerText: true },
        });
        if (!paper) throw new NotFoundException('Paper not found.');
        const sections = (paper.readerText as ReaderSection[] | null) ?? [];
        if (paper.indexStatus !== 'INDEXED' || sections.length === 0) {
          throw new ConflictException(
            'This paper is still being read. Try again in a minute.',
          );
        }
        // Only the author's own chat on this paper (row-level security also
        // hides another member's): anything else is "not found"
        const chat = chatId
          ? await tx.paperChat.findFirst({
              where: {
                id: chatId,
                workspacePaperId: paperId,
                userId: scope.userId,
              },
              select: {
                id: true,
                title: true,
                memory: true,
                memoryThroughMessageId: true,
              },
            })
          : await tx.paperChat.create({
              data: {
                workspaceId: scope.workspaceId,
                userId: scope.userId,
                scope: 'PAPER',
                workspacePaperId: paperId,
                title: chatTitle(question),
              },
              select: {
                id: true,
                title: true,
                memory: true,
                memoryThroughMessageId: true,
              },
            });
        if (!chat) throw new NotFoundException('Chat not found.');
        if (chatId) await this.oneTurnAtATime(tx, scope, chat.id);
        await tx.chatMessage.create({
          data: {
            workspaceId: scope.workspaceId,
            userId: scope.userId,
            chatId: chat.id,
            role: 'USER',
            text: question,
          },
        });
        const messages = await tx.chatMessage.findMany({
          where: { chatId: chat.id },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, role: true, text: true, status: true },
        });
        await tx.paperChat.updateMany({
          where: { id: chat.id },
          data: { updatedAt: new Date() },
        });
        const { window } = planMemory(
          messages as StoredMessage[],
          chat.memoryThroughMessageId,
        );
        return {
          title: chat.title,
          turn: {
            scope,
            paperId,
            chatId: chat.id,
            question,
            memory: chat.memory,
            window,
            sections,
            place,
          },
        };
      },
    );
  }

  /**
   * A chat takes one question at a time: its row is locked until this
   * transaction ends, and a question still waiting for its answer refuses the
   * next one. Answers are saved in the order they finish, and history pairs a
   * question with the message after it, so two questions in flight could pair
   * an answer with the wrong question. A question left unanswered for
   * ASK_TURN_STALE_MS (its run crashed) no longer blocks the chat.
   */
  private async oneTurnAtATime(
    tx: WorkspaceTx,
    scope: WorkspaceScope,
    chatId: string,
  ) {
    await tx.$queryRaw`
      SELECT "id" FROM "public"."paper_chat"
      WHERE "workspace_id" = ${scope.workspaceId}::uuid AND "id" = ${chatId}::uuid
      FOR UPDATE`;
    const last = await tx.chatMessage.findFirst({
      where: { chatId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { role: true, createdAt: true },
    });
    if (
      last?.role === 'USER' &&
      Date.now() - last.createdAt.getTime() < ASK_TURN_STALE_MS
    ) {
      throw new ConflictException(
        'Wait for the answer to your last question, then ask the next one.',
      );
    }
  }

  private context(scope: WorkspaceScope): AiCallContext {
    return {
      feature: 'PAPER_QUESTION',
      promptVersion: ASK_PROMPT_VERSION,
      userId: scope.userId,
      workspaceId: scope.workspaceId,
    };
  }

  /** Retrieves, asks the model, saves and streams; never throws. */
  private async answer(turn: Turn, queue: EventQueue<AskEvent>) {
    const { scope } = turn;
    try {
      const previous = previousQuestion(turn.window);
      // A follow-up such as "and its limitations?" still finds the right passages
      const query = previous ? `${previous}\n${turn.question}` : turn.question;
      const [vector] = await this.ai.embed(
        this.context(scope),
        [query],
        'query',
      );
      const passages = await this.retrieve(turn, vector!);

      if (!passages[0] || passages[0].similarity < ASK_MIN_SIMILARITY) {
        // The paper is not close to the question: no model call, no invented answer
        this.logger.log(
          `ask in chat ${turn.chatId}: no passage close enough (best ${passages[0]?.similarity.toFixed(2) ?? 'none'})`,
        );
        const points: AskPoint[] = [
          { point: { text: NOT_COVERED_TEXT, citations: [] }, chunkIds: [] },
        ];
        queue.push({ type: 'point', point: points[0]!.point });
        await this.finish(turn, points, false, queue);
        return;
      }

      const paragraphs = paragraphIndex(turn.sections);
      const order = paragraphOrder(turn.sections);
      const check = (line: string) =>
        toAskPoint(line, passages, paragraphs, order);
      const points: AskPoint[] = [];
      const request = buildAskPrompt({
        history: historyMessages(turn.memory, turn.window),
        passages,
        sections: turn.sections,
        question: turn.question,
      });
      const splitter = new LineSplitter();
      const take = (line: string) => {
        const checked = check(line);
        if (!checked) return;
        points.push(checked);
        queue.push({ type: 'point', point: checked.point });
      };
      const usable = (whole: string) => {
        const lines = new LineSplitter();
        return [...lines.push(whole), ...lines.flush()].some((line) =>
          Boolean(check(line)),
        );
      };
      const stream = this.ai.streamChat(this.context(scope), request, {
        usable,
        requireComplete: true,
      });
      for await (const chunk of stream) {
        for (const line of splitter.push(chunk)) take(line);
      }
      for (const line of splitter.flush()) take(line);

      if (points.length === 0) {
        await this.fail(turn, NO_POINTS, queue);
        return;
      }
      await this.finish(
        turn,
        points,
        points.some((p) => p.point.citations.length > 0),
        queue,
      );
    } catch (error) {
      this.logger.warn(
        `ask in chat ${turn.chatId} failed: ${errorText(error)}`,
      );
      await this.fail(turn, failureMessage(error), queue);
    } finally {
      queue.end();
    }
  }

  /**
   * Exact search over this paper's chunks (no vector index: about 100 chunks
   * need none, and an index filtered by club can return too few,
   * docs/schema-review.md section 7). Raw SQL, so it names the workspace and
   * the paper itself; row-level security checks the workspace again.
   */
  private async retrieve(turn: Turn, vector: number[]): Promise<Passage[]> {
    const literal = `[${vector.join(',')}]`;
    const { workspaceId, userId } = turn.scope;
    return this.prisma.forWorkspace(
      workspaceId,
      userId,
      (tx) =>
        tx.$queryRaw<Passage[]>`
        SELECT "id", "text", "section_heading" AS "sectionHeading",
          "first_paragraph_id" AS "firstParagraphId",
          "last_paragraph_id" AS "lastParagraphId",
          (1 - ("embedding" <=> ${literal}::vector))::float8 AS "similarity"
        FROM "public"."paper_chunk"
        WHERE "workspace_id" = ${workspaceId}::uuid
          AND "workspace_paper_id" = ${turn.paperId}::uuid
          AND "embedding" IS NOT NULL
          AND "embedding_model" = ${EMBEDDING_MODEL}
        ORDER BY "embedding" <=> ${literal}::vector
        LIMIT ${ASK_PASSAGE_LIMIT}`,
    );
  }

  /** Saves the answer, tells the reader, then updates the chat's memory. */
  private async finish(
    turn: Turn,
    points: AskPoint[],
    grounded: boolean,
    queue: EventQueue<AskEvent>,
  ) {
    const messageId = await this.save(turn, points, grounded, 'READY');
    const remainingQuestions = await this.questions.left(
      turn.scope,
      turn.place,
    );
    this.logger.log(
      `ask in chat ${turn.chatId} answered: ${points.length} points, ${points.reduce((n, p) => n + p.point.citations.length, 0)} citations, grounded ${grounded}`,
    );
    queue.push({
      type: 'done',
      chatId: turn.chatId,
      messageId,
      points: points.map((p) => p.point),
      grounded,
      remainingQuestions,
    });
    queue.end();
    await this.remember(turn.scope, turn.chatId);
  }

  /** The answer, its citations and the chat's new time, in one transaction. */
  private async save(
    turn: Turn,
    points: AskPoint[],
    grounded: boolean | null,
    status: 'READY' | 'FAILED',
  ): Promise<string> {
    const { scope } = turn;
    const shown: SummaryPoint[] = points.map((p) => p.point);
    const citations = points.flatMap((p) =>
      p.point.citations.map((c, i) => ({ ...c, chunkId: p.chunkIds[i]! })),
    );
    return this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const message = await tx.chatMessage.create({
          data: {
            workspaceId: scope.workspaceId,
            userId: scope.userId,
            chatId: turn.chatId,
            role: 'ASSISTANT',
            text: shown.map((p) => p.text).join('\n\n'),
            points: shown as unknown as Prisma.InputJsonValue,
            grounded,
            status,
          },
          select: { id: true },
        });
        if (citations.length > 0) {
          await tx.chatCitation.createMany({
            data: citations.map((c, position) => ({
              workspaceId: scope.workspaceId,
              userId: scope.userId,
              messageId: message.id,
              workspacePaperId: turn.paperId,
              chunkId: c.chunkId,
              sectionNumber: c.sectionNumber,
              paragraphId: c.paragraphId,
              position,
            })),
          });
        }
        await tx.paperChat.updateMany({
          where: { id: turn.chatId },
          data: { updatedAt: new Date() },
        });
        return message.id;
      },
    );
  }

  /**
   * Keeps the failed answer in the chat (never sent back as history), gives the
   * question back to the member's hour and tells the reader.
   */
  private async fail(turn: Turn, message: string, queue: EventQueue<AskEvent>) {
    await this.questions.giveBack(turn.scope, turn.place.id);
    try {
      await this.save(
        turn,
        [{ point: { text: message, citations: [] }, chunkIds: [] }],
        null,
        'FAILED',
      );
    } catch (error) {
      this.logger.error(
        `could not save the failed answer of chat ${turn.chatId}: ${errorText(error)}`,
      );
    }
    queue.push({ type: 'error', message });
  }

  /**
   * When more than HISTORY_MAX usable messages are not in the summary yet,
   * all but the last HISTORY_WINDOW are folded into it. A failure only logs: the
   * next answer tries again. The write checks the summary is still the one
   * this run started from, so two runs cannot overwrite each other with an
   * older one.
   */
  private async remember(scope: WorkspaceScope, chatId: string) {
    // Claimed before any model call, so a second answer finishing meanwhile
    // does not pay for the same summary; across API instances the write's
    // check below still keeps only one
    if (this.remembering.has(chatId)) return;
    this.remembering.add(chatId);
    try {
      const { workspaceId, userId } = scope;
      const state = await this.prisma.forWorkspace(
        workspaceId,
        userId,
        async (tx) => {
          const chat = await tx.paperChat.findFirst({
            where: { id: chatId },
            select: { memory: true, memoryThroughMessageId: true },
          });
          if (!chat) return null;
          const messages = await tx.chatMessage.findMany({
            where: { chatId },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: { id: true, role: true, text: true, status: true },
          });
          return { chat, messages: messages as StoredMessage[] };
        },
      );
      if (!state) return;
      const { toSummarize } = planMemory(
        state.messages,
        state.chat.memoryThroughMessageId,
      );
      if (toSummarize.length === 0) return;

      let summary = '';
      const stream = this.ai.streamChat(
        { ...this.context(scope), promptVersion: MEMORY_PROMPT_VERSION },
        buildMemoryPrompt(state.chat.memory, toSummarize),
        { requireComplete: true },
      );
      for await (const piece of stream) summary += piece;
      summary = summary.trim();
      if (!summary) return;

      const through = toSummarize.at(-1)!.id;
      const was = state.chat.memoryThroughMessageId;
      const saved = await this.prisma.forWorkspace(
        workspaceId,
        userId,
        (tx) =>
          // Raw, so the chat's list order (updated_at) is not touched
          tx.$executeRaw`
            UPDATE "public"."paper_chat"
            SET "memory" = ${summary}, "memory_through_message_id" = ${through}::uuid
            WHERE "workspace_id" = ${workspaceId}::uuid
              AND "id" = ${chatId}::uuid
              AND "memory_through_message_id" IS NOT DISTINCT FROM ${was}::uuid`,
      );
      this.logger.log(
        `chat ${chatId} memory ${saved === 0 ? 'kept (another run was first)' : 'updated'}: ${toSummarize.length} messages folded in`,
      );
    } catch (error) {
      this.logger.warn(
        `chat ${chatId} memory not updated: ${errorText(error)}`,
      );
    } finally {
      this.remembering.delete(chatId);
    }
  }
}
