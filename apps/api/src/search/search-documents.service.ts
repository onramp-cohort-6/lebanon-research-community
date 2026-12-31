import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@repo/db';
import { PrismaService } from '../database/prisma.service';
import { EMBEDDER } from './index-settings';
import type { SearchDocument } from './search-engine';
import type { SearchKind } from './search.constants';

/**
 * Which rows are public, on their main table `e`. Clubs all are: this is the
 * directory card's name, topics and description, never what is inside a club.
 */
const PUBLIC: Record<SearchKind, Prisma.Sql> = {
  PAPER: Prisma.sql`paper e WHERE e.lookup_status = 'FOUND' AND e.type IS DISTINCT FROM 'OTHER'`,
  PERSON: Prisma.sql`user_account e WHERE e.onboarded_at IS NOT NULL`,
  CLUB: Prisma.sql`workspace e WHERE true`,
  INSTITUTION: Prisma.sql`organization e WHERE e.status = 'ACTIVE'`,
};

/**
 * What the index holds of each kind: public fields only, each named here.
 * jsonb_strip_nulls leaves an unknown year out, so it sorts last.
 */
const FIELDS: Record<SearchKind, Prisma.Sql> = {
  PAPER: Prisma.sql`
    'title', e.title,
    'abstract', e.abstract,
    'year', e.year,
    'citationCount', e.citation_count,
    'embeddingModel', e.embedding_model,
    'authors', (SELECT coalesce(jsonb_agg(a.name ORDER BY a.position), '[]')
                  FROM paper_author a WHERE a.paper_id = e.id),
    'topics', (SELECT coalesce(jsonb_agg(DISTINCT t.slug), '[]')
                 FROM paper_subtopic ps
                 JOIN subtopic st ON st.id = ps.subtopic_id
                 JOIN topic t ON t.id = st.topic_id
                WHERE ps.paper_id = e.id)`,
  PERSON: Prisma.sql`
    'name', e.name,
    'headline', (SELECT p.headline FROM researcher_profile p WHERE p.user_id = e.id),
    'city', (SELECT p.city FROM researcher_profile p WHERE p.user_id = e.id),
    'abroad', coalesce((SELECT p.is_abroad FROM researcher_profile p WHERE p.user_id = e.id), false),
    'institution', (SELECT jsonb_build_array(o.short_name, o.name)
                      FROM affiliation a JOIN organization o ON o.id = a.organization_id
                     WHERE a.user_id = e.id AND a.is_primary),
    'organizationIds', (SELECT coalesce(jsonb_agg(a.organization_id ORDER BY a.organization_id), '[]')
                          FROM affiliation a WHERE a.user_id = e.id),
    'subtopics', (SELECT coalesce(jsonb_agg(st.slug ORDER BY st.slug), '[]')
                    FROM researcher_interest i JOIN subtopic st ON st.id = i.subtopic_id
                   WHERE i.user_id = e.id),
    'verified', EXISTS (SELECT 1 FROM achievement v
                         WHERE v.user_id = e.id AND v.status = 'VERIFIED')`,
  CLUB: Prisma.sql`
    'name', e.name,
    'description', e.description,
    'rankScore', e.rank_score,
    'topics', (SELECT coalesce(jsonb_agg(st.name ORDER BY st.name), '[]')
                 FROM workspace_subtopic ws JOIN subtopic st ON st.id = ws.subtopic_id
                WHERE ws.workspace_id = e.id)`,
  INSTITUTION: Prisma.sql`
    'name', e.name,
    'shortName', e.short_name`,
};

/** Reads what the search indexes hold from PostgreSQL. */
@Injectable()
export class SearchDocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The documents of these ids, as the rows are now. An id with no public row
   * is left out: its document must go. Vectors are read only when asked for:
   * comparing hashes does not need 6 KB a paper.
   */
  async byIds(
    kind: SearchKind,
    ids: string[],
    withVectors = true,
  ): Promise<SearchDocument[]> {
    if (ids.length === 0) return [];
    const vectors = kind === 'PAPER' && withVectors;
    const rows = await this.prisma.$queryRaw<
      { id: string; fields: Record<string, unknown>; vector: string | null }[]
    >`
      SELECT e.id::text AS id,
             jsonb_strip_nulls(jsonb_build_object(${FIELDS[kind]})) AS fields,
             ${vectors ? Prisma.sql`e.embedding::text` : Prisma.sql`NULL`} AS vector
        FROM ${PUBLIC[kind]} AND e.id = ANY(${ids}::uuid[])`;
    return rows.map(({ id, fields, vector }) => {
      if (typeof fields.city === 'string') {
        fields.city = fields.city.toLowerCase(); // only a filter, any case
      }
      return {
        id,
        ...fields,
        hash: hashOf(fields),
        ...(vectors && {
          _vectors: {
            [EMBEDDER]: vector ? (JSON.parse(vector) as number[]) : null,
          },
        }),
      };
    });
  }

  /** Every public id of a kind, in id order, a page at a time. */
  async *ids(kind: SearchKind, pageSize: number): AsyncGenerator<string[]> {
    let after = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT e.id::text AS id FROM ${PUBLIC[kind]} AND e.id > ${after}::uuid
         ORDER BY e.id LIMIT ${pageSize}`;
      const last = rows.at(-1);
      if (!last) return;
      yield rows.map((row) => row.id);
      if (rows.length < pageSize) return;
      after = last.id;
    }
  }

  async *all(
    kind: SearchKind,
    pageSize: number,
  ): AsyncGenerator<SearchDocument[]> {
    for await (const ids of this.ids(kind, pageSize)) {
      yield await this.byIds(kind, ids);
    }
  }
}

/** jsonb keeps its keys in one order, so equal fields give an equal hash. */
function hashOf(fields: Record<string, unknown>): string {
  return createHash('sha1').update(JSON.stringify(fields)).digest('hex');
}
