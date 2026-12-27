import { BadRequestException } from '@nestjs/common';
import { decodeCatalogCursor, encodeCatalogCursor } from './catalog-cursor';

const id = '0193f0c2-0000-7000-8000-000000000001';
const encode = (value: unknown) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');

describe('catalog cursor', () => {
  it('reads back exactly what it wrote, a rank included', () => {
    const cursor = { order: 'match', key: 0.6079271, id } as const;
    expect(decodeCatalogCursor(encodeCatalogCursor(cursor), 'match')).toEqual(
      cursor,
    );
  });

  it('reads back a place in a list from Meilisearch', () => {
    const cursor = { order: 'match', offset: 20, meaning: true } as const;
    expect(decodeCatalogCursor(encodeCatalogCursor(cursor), 'match')).toEqual(
      cursor,
    );
  });

  it('is null for the first page', () => {
    expect(decodeCatalogCursor(undefined, 'new')).toBeNull();
  });

  it.each([
    ['another order', encode(['cited', 3, id])],
    ['no JSON', 'abc'],
    ['a key that is not a number', encode(['new', '3', id])],
    ['an id that is not a UUID', encode(['new', 3, 'x'])],
    ['a place without its kind of list', encode(['new', 20])],
    ['something else', encode({ order: 'new' })],
  ])('refuses %s', (_name, value) => {
    expect(() => decodeCatalogCursor(value, 'new')).toThrow(
      BadRequestException,
    );
  });
});
