import type { PaperCardResponse } from '@repo/contracts';
import type { PrismaService } from '../database/prisma.service';

type Copies = PaperCardResponse['workspaceCopies'];

/**
 * The copies of each public paper in the caller's own clubs, by paper id. Each
 * club's library is read inside that club's scope, so a copy in a club the
 * caller is not in never shows. Call it outside any transaction.
 */
export async function workspaceCopies(
  prisma: PrismaService,
  userId: string,
  paperIds: string[],
): Promise<Map<string, Copies>> {
  const copies = new Map<string, Copies>();
  if (paperIds.length === 0) return copies;
  const memberships = await prisma.forUser(userId, (tx) =>
    tx.membership.findMany({
      where: { userId },
      orderBy: { joinedAt: 'asc' },
      select: { workspaceId: true },
    }),
  );
  // One at a time: each takes a pooled connection
  for (const { workspaceId } of memberships) {
    const rows = await prisma.forWorkspace(workspaceId, userId, (tx) =>
      tx.workspacePaper.findMany({
        where: { paperId: { in: paperIds } },
        select: {
          id: true,
          paperId: true,
          workspace: { select: { slug: true, name: true } },
        },
      }),
    );
    for (const row of rows) {
      if (!row.paperId) continue;
      const found = copies.get(row.paperId) ?? [];
      found.push({
        workspaceSlug: row.workspace.slug,
        workspaceName: row.workspace.name,
        workspacePaperId: row.id,
      });
      copies.set(row.paperId, found);
    }
  }
  return copies;
}
