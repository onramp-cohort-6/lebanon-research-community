import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@repo/db';
import type { ResearcherListQuery } from '@repo/contracts';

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
 * Typed text as literal text: Prisma passes a case-insensitive `contains` or
 * `equals` to ILIKE without escaping, so `%` and `_` would match anything and
 * a trailing `\` would be an error.
 */
export function literal(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/**
 * The directory's filters as a Prisma condition (PROJECT_CONTEXT.md 4.1).
 * Each filter that is set must hold. A search matches when every word appears
 * in the name or in the primary institution's short name, in any case, so
 * "haddad layla" and "layla aub" both find Layla Haddad of AUB.
 *
 * Plain ILIKE, without an index: at a few thousand researchers a scan costs a
 * millisecond. pg_trgm comes when it gets slow or when spelling-tolerant
 * search is wanted (Decision Log, 2026-12-18).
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

export function encodeDirectoryCursor(cursor: DirectoryCursor): string {
  return Buffer.from(JSON.stringify([cursor.name, cursor.id])).toString(
    'base64url',
  );
}

export function decodeDirectoryCursor(
  value: string | undefined,
): DirectoryCursor | null {
  if (!value) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, 'base64url').toString());
  } catch {
    throw new BadRequestException('Invalid cursor');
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
