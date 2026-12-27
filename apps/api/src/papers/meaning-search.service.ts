import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { LibrarySearchResult } from '@repo/contracts';
import { EMBEDDING_MODEL } from '../ai/ai.constants';
import { AiProviderError } from '../ai/ai-provider';
import { AiService } from '../ai/ai.service';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import {
  LIBRARY_SEARCH_PROMPT_VERSION,
  MEANING_SEARCH_MIN_SIMILARITY,
  MEANING_SEARCH_RESULTS,
} from './papers.constants';
import { paperInclude, paperOmit, toResponse } from './papers.service';

interface PassageRow {
  workspacePaperId: string;
  text: string;
  sectionHeading: string | null;
  paragraphId: string;
  similarity: number; // cosine: 1 is the same meaning
}

/** Search by meaning in a workspace's own papers (task-21). */
@Injectable()
export class MeaningSearchService {
  private readonly logger = new Logger(MeaningSearchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async search(
    scope: WorkspaceScope,
    query: string,
  ): Promise<LibrarySearchResult[]> {
    const vector = await this.embed(scope, query);
    const { nearest, papers } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        // Raw SQL is not scoped by forWorkspace: it names the workspace
        // itself, and row-level security checks it again.
        // It compares every passage of the club instead of using the vector
        // index, which holds all clubs: that one finds the nearest passages
        // anywhere, then drops other clubs' and leaves a small club with too
        // few results (ARCHITECTURE.md, Dec 21).
        const nearest = await tx.$queryRaw<PassageRow[]>`
          WITH best AS (
            SELECT DISTINCT ON (c.workspace_paper_id)
                   c.id, c.embedding <=> ${`[${vector.join(',')}]`}::vector AS distance
              FROM paper_chunk c
              JOIN workspace_paper p
                ON p.workspace_id = c.workspace_id AND p.id = c.workspace_paper_id
             WHERE c.workspace_id = ${scope.workspaceId}::uuid
               AND c.embedding IS NOT NULL
               AND c.embedding_model = ${EMBEDDING_MODEL}
               AND p.index_status = 'INDEXED'
             ORDER BY c.workspace_paper_id, distance
          )
          SELECT c.workspace_paper_id::text AS "workspacePaperId",
                 c.text,
                 c.section_heading AS "sectionHeading",
                 c.first_paragraph_id AS "paragraphId",
                 1 - best.distance AS similarity
            FROM best
            JOIN paper_chunk c ON c.id = best.id
           WHERE c.workspace_id = ${scope.workspaceId}::uuid
           ORDER BY best.distance, c.id
           LIMIT ${MEANING_SEARCH_RESULTS}`;
        const papers = await tx.workspacePaper.findMany({
          where: { id: { in: nearest.map((row) => row.workspacePaperId) } },
          include: paperInclude,
          omit: paperOmit,
        });
        return { nearest, papers };
      },
    );

    const byId = new Map(papers.map((paper) => [paper.id, paper]));
    const results = nearest
      .filter((row) => row.similarity >= MEANING_SEARCH_MIN_SIMILARITY)
      .flatMap(({ workspacePaperId, text, sectionHeading, paragraphId }) => {
        const paper = byId.get(workspacePaperId);
        return paper
          ? [
              {
                paper: toResponse(paper),
                snippet: {
                  parts: [{ text, isMatch: false }],
                  sectionHeading,
                  paragraphId,
                },
              },
            ]
          : [];
      });
    // The numbers the cut-off is tuned with; never the question itself
    this.logger.log(
      `search by meaning in workspace ${scope.workspaceId}: ${results.length} results, closest ${nearest[0]?.similarity.toFixed(3) ?? 'none'}`,
    );
    return results;
  }

  private async embed(scope: WorkspaceScope, query: string): Promise<number[]> {
    try {
      const [vector] = await this.ai.embed(
        {
          feature: 'SEMANTIC_SEARCH',
          promptVersion: LIBRARY_SEARCH_PROMPT_VERSION,
          userId: scope.userId,
          workspaceId: scope.workspaceId,
        },
        [query],
        'query',
      );
      return vector!; // one text in, one vector out (AiProvider)
    } catch (error) {
      if (!(error instanceof AiProviderError)) throw error;
      this.logger.warn(
        `search by meaning in workspace ${scope.workspaceId}: ${error.message}`,
      );
      throw new ServiceUnavailableException(
        'Search is not available right now. Try again in a moment.',
      );
    }
  }
}
