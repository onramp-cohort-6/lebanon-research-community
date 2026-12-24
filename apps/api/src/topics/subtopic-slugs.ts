import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@repo/db';

/**
 * The ids of the subtopics the wire names by slug, each once. A slug that is
 * not on the fixed list is a 400.
 */
export async function subtopicIds(
  db: Pick<Prisma.TransactionClient, 'subtopic'>,
  slugs: string[],
): Promise<string[]> {
  const wanted = [...new Set(slugs)];
  if (wanted.length === 0) return [];
  const found = await db.subtopic.findMany({
    where: { slug: { in: wanted } },
    select: { id: true, slug: true },
  });
  const ids = new Map(found.map((s) => [s.slug, s.id]));
  return wanted.map((slug) => {
    const id = ids.get(slug);
    if (!id) throw new BadRequestException(`Unknown field: ${slug}.`);
    return id;
  });
}

/** Tags are listed as the fixed list orders them: topic, then subtopic. */
export const SUBTOPIC_ORDER = [
  { subtopic: { topic: { position: 'asc' } } },
  { subtopic: { position: 'asc' } },
] satisfies Prisma.ResearcherInterestOrderByWithRelationInput[] &
  Prisma.WorkspaceSubtopicOrderByWithRelationInput[];
