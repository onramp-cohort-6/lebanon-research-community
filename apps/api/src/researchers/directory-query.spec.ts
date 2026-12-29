import { literal } from '../common/like-pattern';
import { BadRequestException } from '@nestjs/common';
import { researcherListRequestSchema } from '@repo/contracts';
import {
  afterCursor,
  decodeDirectoryCursor,
  directoryWhere,
  encodeDirectoryCursor,
} from './directory-query';

const ORG = '0193b3c4-0000-7000-8000-000000000001';
const ID = '0193b3c4-0000-7000-8000-0000000000aa';

describe('directoryWhere', () => {
  it('has no condition without filters', () => {
    expect(directoryWhere({})).toEqual({ AND: [] });
    expect(directoryWhere({ q: '   ' })).toEqual({ AND: [] });
  });

  it('needs every search word in the name or the primary institution', () => {
    const where = directoryWhere({ q: '  Layla   AUB ' });
    expect(where.AND).toHaveLength(2);
    expect(where).toEqual({
      AND: ['Layla', 'AUB'].map((word) => ({
        OR: [
          { name: { contains: word, mode: 'insensitive' } },
          {
            affiliations: {
              some: {
                isPrimary: true,
                organization: {
                  shortName: { contains: word, mode: 'insensitive' },
                },
              },
            },
          },
        ],
      })),
    });
  });

  it('applies every search word', () => {
    expect(directoryWhere({ q: 'a b c d e f g' }).AND).toHaveLength(7);
  });

  it('searches % and _ as text, not as wildcards', () => {
    expect(literal('50%_off\\')).toBe('50\\%\\_off\\\\');
    expect(directoryWhere({ q: '%' })).toMatchObject({
      AND: [{ OR: [{ name: { contains: '\\%', mode: 'insensitive' } }, {}] }],
    });
  });

  it('matches the city in any case', () => {
    expect(directoryWhere({ city: 'beirut' })).toEqual({
      AND: [
        {
          profile: { is: { city: { equals: 'beirut', mode: 'insensitive' } } },
        },
      ],
    });
  });

  it('matches %, _ and \\ in a city as text, not as wildcards', () => {
    expect(directoryWhere({ city: '50%_off\\' })).toEqual({
      AND: [
        {
          profile: {
            is: {
              city: { equals: '50\\%\\_off\\\\', mode: 'insensitive' },
            },
          },
        },
      ],
    });
  });

  it.each([
    ['ABROAD', true],
    ['LEBANON', false],
  ] as const)('%s means isAbroad %s', (location, isAbroad) => {
    expect(directoryWhere({ location })).toEqual({
      AND: [{ profile: { is: { isAbroad } } }],
    });
  });

  it('counts any affiliation for the institution filter, not only the primary', () => {
    expect(directoryWhere({ organizationId: ORG })).toEqual({
      AND: [{ affiliations: { some: { organizationId: ORG } } }],
    });
  });

  it('needs a verified achievement only when asked', () => {
    expect(directoryWhere({ verifiedOnly: true })).toEqual({
      AND: [{ achievements: { some: { status: 'VERIFIED' } } }],
    });
    expect(directoryWhere({ verifiedOnly: false })).toEqual({ AND: [] });
  });

  it('combines every filter that is set', () => {
    const where = directoryWhere({
      q: 'layla',
      city: 'Beirut',
      location: 'LEBANON',
      organizationId: ORG,
      verifiedOnly: true,
    });
    expect(where.AND).toHaveLength(5);
  });
});

describe('directory cursor', () => {
  it('round-trips any name, including Arabic and quotes', () => {
    for (const name of ['Layla Haddad', 'ليلى حداد', 'O"Brien | x', '']) {
      const cursor = { name, id: ID };
      const encoded = encodeDirectoryCursor(cursor);
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeDirectoryCursor(encoded)).toEqual(cursor);
    }
  });

  it('fits the request schema for the longest possible name', () => {
    const worst = encodeDirectoryCursor({
      name: '\u0001'.repeat(100),
      id: ID,
    });
    expect(
      researcherListRequestSchema.safeParse({ cursor: worst }).success,
    ).toBe(true);
  });

  it('is null without a value', () => {
    expect(decodeDirectoryCursor(undefined)).toBeNull();
    expect(afterCursor(null)).toEqual({});
  });

  it.each([
    'not-base64-json',
    Buffer.from('["Layla"]').toString('base64url'),
    Buffer.from('["Layla","not-a-uuid"]').toString('base64url'),
    Buffer.from('{"name":"x","id":"y"}').toString('base64url'),
    Buffer.from(JSON.stringify(['a\u0000b', ID])).toString('base64url'),
  ])('refuses a made-up cursor (%s)', (value) => {
    expect(() => decodeDirectoryCursor(value)).toThrow(BadRequestException);
  });

  it('continues after the last name, then after the last id for the same name', () => {
    expect(afterCursor({ name: 'Layla', id: ID })).toEqual({
      OR: [{ name: { gt: 'Layla' } }, { name: 'Layla', id: { gt: ID } }],
    });
  });
});
