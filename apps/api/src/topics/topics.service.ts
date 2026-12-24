import { Injectable } from '@nestjs/common';
import type { TopicListResponse } from '@repo/contracts';
import { PrismaService } from '../database/prisma.service';

/** The fixed topic tree (task-25). Public reference data: no workspace. */
@Injectable()
export class TopicsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<TopicListResponse> {
    const [topics, counts] = await Promise.all([
      this.prisma.topic.findMany({
        select: {
          id: true,
          slug: true,
          name: true,
          subtopics: {
            select: { slug: true, name: true },
            orderBy: { position: 'asc' },
          },
        },
        orderBy: { position: 'asc' },
      }),
      // A paper tagged with two subtopics of a topic counts once
      this.prisma.$queryRaw<{ id: string; n: number }[]>`
        SELECT s.topic_id::text AS id, count(DISTINCT p.paper_id)::int AS n
        FROM "public"."paper_subtopic" p
        JOIN "public"."subtopic" s ON s.id = p.subtopic_id
        GROUP BY s.topic_id`,
    ]);
    const papers = new Map(counts.map((c) => [c.id, c.n]));
    return {
      topics: topics.map(({ id, ...topic }) => ({
        ...topic,
        paperCount: papers.get(id) ?? 0,
      })),
    };
  }
}
