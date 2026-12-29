import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type { ResearcherListQuery } from '@repo/contracts';
import { literal } from '../common/like-pattern';
import { equals } from '../search/search-engine';
import { MAX_RESULTS } from '../search/search.constants';

/** Researchers per page of the directory. */
export const DIRECTORY_PAGE_SIZE = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Where a page ends: the name and id of its last researcher. */
export interface DirectoryCursor {
  name: string;
  id: string;
}

type Filters = Omit<ResearcherListQuery, 'cursor'>;

/**
 * The directory's filters as a Prisma condition (PROJECT_CONTEXT.md 4.1).
 * Each filter that is set must hold. A search matches when every word appears
 * in the name or in the primary institution's short name, in any case, so
 * "haddad layla" and "layla aub" both find Layla Haddad of AUB.
 *
 * This answers a list without words, and a search while Meilisearch, which
 * forgives typos, is away (task-111). Plain ILIKE, without an index: at a few
 * thousand researchers a scan costs a millisecond.
 */
export function directoryWhere(filters: Filters): Prisma.UserWhereInput {
  const and: Prisma.UserWhereInput[] = [];

  // The request schema caps q at 100 characters, which bounds the words
  const words = (filters.q ?? '').split(/\s+/).filter(Boolean);
  for (const word of words) {
    and.push({
      OR: [
        { name: { contains: literal(word), mode: 'insensitive' } },
        {
          affiliations: {
            some: {
              isPrimary: true,
              organization: {
                shortName: { contains: literal(word), mode: 'insensitive' },
              },
            },
          },
        },
      ],
    });
  }

  if (filters.city) {
    and.push({
      profile: {
        is: { city: { equals: literal(filters.city), mode: 'insensitive' } },
      },
    });
  }
  if (filters.location) {
    and.push({
      profile: { is: { isAbroad: filters.location === 'ABROAD' } },
    });
  }
  if (filters.organizationId) {
    and.push({
      affiliations: { some: { organizationId: filters.organizationId } },
    });
  }
  if (filters.subtopic) {
    and.push({
      interests: { some: { subtopic: { slug: filters.subtopic } } },
    });
  }
  if (filters.verifiedOnly) {
    and.push({ achievements: { some: { status: 'VERIFIED' } } });
  }

  return { AND: and };
}

/** The same filters for Meilisearch, which matches the words itself. */
export function directoryFilter(filters: Filters): string[] {
  const filter: string[] = [];
  if (filters.city) filter.push(equals('city', filters.city.toLowerCase()));
  if (filters.location) {
    filter.push(equals('abroad', filters.location === 'ABROAD'));
  }
  if (filters.organizationId) {
    filter.push(equals('organizationIds', filters.organizationId));
  }
  if (filters.subtopic) filter.push(equals('subtopics', filters.subtopic));
  if (filters.verifiedOnly) filter.push(equals('verified', true));
  return filter;
}

/** Researchers after the cursor, in (name, id) order. */
export function afterCursor(
  cursor: DirectoryCursor | null,
): Prisma.UserWhereInput {
  if (!cursor) return {};
  return {
    OR: [
      { name: { gt: cursor.name } },
      { name: cursor.name, id: { gt: cursor.id } },
    ],
  };
}

/** Where a page of Meilisearch's results ends: how many came before. */
export interface OffsetCursor {
  offset: number;
}

export function encodeDirectoryCursor(
  cursor: DirectoryCursor | OffsetCursor,
): string {
  const parts = 'offset' in cursor ? [cursor.offset] : [cursor.name, cursor.id];
  return Buffer.from(JSON.stringify(parts)).toString('base64url');
}

export function decodeDirectoryCursor(
  value: string | undefined,
): DirectoryCursor | OffsetCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString());
  } catch {
    throw new BadRequestException('Invalid cursor');
  }
  if (
    Array.isArray(parsed) &&
    parsed.length === 1 &&
    Number.isInteger(parsed[0]) &&
    parsed[0] > 0 &&
    parsed[0] < MAX_RESULTS
  ) {
    return { offset: parsed[0] as number };
  }
  if (
    !Array.isArray(parsed) ||
    parsed.length !== 2 ||
    typeof parsed[0] !== 'string' ||
    typeof parsed[1] !== 'string' ||
    !UUID.test(parsed[1]) ||
    // Postgres text cannot hold NUL, so no real name has one
    parsed[0].includes('\u0000')
  ) {
    throw new BadRequestException('Invalid cursor');
  }
  return { name: parsed[0], id: parsed[1] };
}
