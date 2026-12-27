import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { AiService } from '../../ai/ai.service';
import { PrismaService } from '../../database/prisma.service';
import { PAPER_DESCRIBE_QUEUE, PAPER_JOBS } from '../papers.constants';
import {
  DESCRIBE_PROMPT_VERSION,
  buildDescribePrompt,
  parseDescription,
} from './describe-prompt';

export interface PaperDescribeJob {
  paperId: string; // a public catalog row, no workspace
}

/**
 * Gives a public paper its topics and its one-sentence takeaway with one AI
 * call (task-50), once its details are found. Only the public title and
 * abstract are sent, so the call belongs to no club and to no person.
 */
@Injectable()
export class PaperDescribeService {
  private readonly logger = new Logger(PaperDescribeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly config: ConfigService,
    @InjectQueue(PAPER_DESCRIBE_QUEUE) private readonly queue: Queue,
  ) {}

  /** Queues the paper's description; one waiting job per paper. */
  async request(paperId: string): Promise<void> {
    await this.queue.add(
      PAPER_JOBS.DESCRIBE,
      { paperId } satisfies PaperDescribeJob,
      { jobId: `describe-${paperId}` },
    );
  }

  /**
   * Returns what happened, for the job's log. A failed call is thrown. The
   * last try saves the topics even when the takeaway cannot be used.
   */
  async describe(paperId: string, lastAttempt: boolean): Promise<string> {
    // Without an API key the fake provider answers. Its text would stay in the
    // catalog for good, so outside the tests such a paper is left as it is.
    if (
      this.ai.chatModel === 'fake' &&
      this.config.get<string>('NODE_ENV') !== 'test'
    ) {
      return 'SKIPPED (no AI key)';
    }
    const paper = await this.prisma.paper.findUnique({
      where: { id: paperId },
      select: {
        title: true,
        abstract: true,
        lookupStatus: true,
        takeaway: true,
        _count: { select: { subtopics: true } },
      },
    });
    if (
      paper?.lookupStatus !== 'FOUND' ||
      paper.takeaway !== null ||
      paper._count.subtopics > 0
    ) {
      return 'SKIPPED';
    }
    const subtopics = await this.prisma.subtopic.findMany({
      select: {
        id: true,
        slug: true,
        name: true,
        topic: { select: { name: true } },
      },
      orderBy: [{ topic: { position: 'asc' } }, { position: 'asc' }],
    });
    const choices = subtopics.map(({ slug, name, topic }) => ({
      slug,
      name,
      topic: topic.name,
    }));

    const parse = (text: string) =>
      parseDescription(text, paper, choices, lastAttempt);
    let answer = '';
    const stream = this.ai.streamChat(
      { feature: 'PAPER_DESCRIBE', promptVersion: DESCRIBE_PROMPT_VERSION },
      buildDescribePrompt(paper, choices),
      {
        requireComplete: true,
        usable: (text) => parse(text) !== null,
      },
    );
    for await (const piece of stream) answer += piece;
    const description = parse(answer);
    if (!description) throw new Error('The description was not usable.');

    const chosen = new Set(description.subtopics);
    await this.prisma.$transaction([
      this.prisma.paper.updateMany({
        where: { id: paperId, takeaway: null },
        data: { takeaway: description.takeaway },
      }),
      this.prisma.paperSubtopic.createMany({
        data: subtopics
          .filter((s) => chosen.has(s.slug))
          .map((s) => ({ paperId, subtopicId: s.id })),
        skipDuplicates: true,
      }),
    ]);
    this.logger.log(
      `described paper ${paperId}: ${description.subtopics.join(', ') || 'no subtopic'}`,
    );
    return 'DESCRIBED';
  }
}
