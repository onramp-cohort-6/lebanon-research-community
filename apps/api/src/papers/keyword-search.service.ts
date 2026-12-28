import { Injectable } from '@nestjs/common';
import type { LibrarySearchResult } from '@repo/contracts';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { KEYWORD_SEARCH_RESULTS } from './papers.constants';
import { paperInclude, paperOmit, toResponse } from './papers.service';
import {
  HEADLINE_OPTIONS,
  MATCH_END,
  MATCH_START,
  toSnippetParts,
} from './search-snippet';

interface MatchRow {
  workspacePaperId: string;
  passage: string | null; // null: the title, authors or abstract matched
  sectionHeading: string | null;
  paragraphId: string | null;
  abstract: string | null;
}

/**
 * A dash with spaces around it is punctuation, as in "Cedar - growth", but
 * websearch_to_tsquery reads it as "without growth": the paper with exactly
 * that title would not match.
 */
const SPACED_DASH = /(^|\s)-+(?=\s|$)/g;

/** Search by keyword in a workspace's own papers (task-24). */
@Injectable()
export class KeywordSearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    scope: WorkspaceScope,
    q: string,
  ): Promise<LibrarySearchResult[]> {
    const { matches, papers } = await this.prisma.forWorkspace(
      scope.workspaceId,
      scope.userId,
      async (tx) => {
        const matches = await this.match(
          tx,
          scope.workspaceId,
          q.replace(SPACED_DASH, '$1'),
        );
        const papers = await tx.workspacePaper.findMany({
          where: { id: { in: matches.map((row) => row.workspacePaperId) } },
          include: paperInclude,
          omit: paperOmit,
        });
        return { matches, papers };
      },
    );

    const byId = new Map(papers.map((paper) => [paper.id, paper]));
    return matches.flatMap((row) => {
      const paper = byId.get(row.workspacePaperId);
      return paper
        ? [{ paper: toResponse(paper), snippet: toSnippet(row) }]
        : [];
    });
  }

  /**
   * The best papers for the words, each with its best passage. A paper matches
   * by its details (title, authors, abstract), read or not, or by a passage of
   * its text once it is indexed. Raw SQL is not scoped by forWorkspace: every
   * tenant table names the workspace itself, and row-level security checks it
   * again. A search of only common or excluded words ("the", "-cedar") has
   * nothing to look for (querytree) and finds nothing.
   */
  private match(
    tx: Pick<PrismaService, '$queryRaw'>,
    workspaceId: string,
    q: string,
  ): Promise<MatchRow[]> {
    const markers = MATCH_START + MATCH_END;
    return tx.$queryRaw<MatchRow[]>`
      WITH search AS (
        SELECT query
          FROM websearch_to_tsquery('english', ${q}) AS query
         WHERE querytree(query) NOT IN ('', 'T')
      ),
      details AS (
        SELECT p.id, p.index_status, c.abstract,
               setweight(to_tsvector('english', coalesce(c.title, p.title, '')), 'A')
               || setweight(to_tsvector('english', coalesce(
                    (SELECT string_agg(a.name, ', ' ORDER BY a.position)
                       FROM paper_author a WHERE a.paper_id = c.id), '')), 'B')
               || setweight(to_tsvector('english', coalesce(c.abstract, '')), 'C')
                 AS words
          FROM workspace_paper p
          LEFT JOIN paper c ON c.id = p.paper_id
         WHERE p.workspace_id = ${workspaceId}::uuid
      ),
      passages AS (
        SELECT DISTINCT ON (k.workspace_paper_id)
               k.workspace_paper_id, k.id, ts_rank(k.search_text, s.query) AS rank
          FROM paper_chunk k
          JOIN search s ON k.search_text @@ s.query
         WHERE k.workspace_id = ${workspaceId}::uuid
         ORDER BY k.workspace_paper_id, rank DESC, k.position
      ),
      best AS (
        SELECT d.id, d.abstract, b.id AS passage_id,
               greatest(ts_rank(d.words, s.query), coalesce(b.rank, 0)) AS rank
          FROM details d
         CROSS JOIN search s
          LEFT JOIN passages b
            ON b.workspace_paper_id = d.id AND d.index_status = 'INDEXED'
         WHERE d.words @@ s.query OR b.id IS NOT NULL
         ORDER BY rank DESC, d.id DESC
         LIMIT ${KEYWORD_SEARCH_RESULTS}
      )
      SELECT best.id::text AS "workspacePaperId",
             ts_headline('english', translate(k.text, ${markers}, ''),
               s.query, ${HEADLINE_OPTIONS}) AS passage,
             k.section_heading AS "sectionHeading",
             k.first_paragraph_id AS "paragraphId",
             ts_headline('english', translate(best.abstract, ${markers}, ''),
               s.query, ${HEADLINE_OPTIONS}) AS abstract
        FROM best
       CROSS JOIN search s
        LEFT JOIN paper_chunk k
          ON k.id = best.passage_id AND k.workspace_id = ${workspaceId}::uuid
       ORDER BY best.rank DESC, best.id DESC`;
  }
}

function toSnippet(row: MatchRow): LibrarySearchResult['snippet'] {
  if (row.passage !== null) {
    return {
      parts: toSnippetParts(row.passage),
      sectionHeading: row.sectionHeading,
      paragraphId: row.paragraphId,
    };
  }
  const parts = toSnippetParts(row.abstract ?? '');
  return parts.some((part) => part.isMatch)
    ? { parts, sectionHeading: 'Abstract', paragraphId: null }
    : null;
}
